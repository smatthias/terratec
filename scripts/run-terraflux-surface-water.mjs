import {execFile, spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {mkdtemp, open, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {MAX_TERRAFLUX_MODEL_BYTES, verifyTerraFluxModel} from '../shared/terraflux-model.mjs';

const run = promisify(execFile);
const receiverCommit = '8fbe639f9530842dd9e76b59a58780200542c123';
const scenario = 'closed-floor-rainfall-v1';
const usage = 'node scripts/run-terraflux-surface-water.mjs --capabilities | MODEL.json TERRAFLUX_CHECKOUT';
const controller = new AbortController();
const interrupt = () => controller.abort();
const capabilities = {
  scenario, receiverCommit, kernel: 'advance_surface_water',
  frame: {east: 'x', north: '-z', up: 'y', units: 'm', georeference: null},
  limits: {rooms: 1, openings: 0, furniture: 0, widthM: 6, depthM: 4, cellSizeM: 1, steps: 1},
  forcing: {timestepSeconds: 10, routingSpeedMPerS: 0.1, initialDepthM: 0, rainfallDepthM: 0.002}
};

async function readModel(path) {
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > MAX_TERRAFLUX_MODEL_BYTES) {
      throw Error('Use a regular TerraFlux model file within 2 MiB');
    }
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const part = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!part.bytesRead) break;
      offset += part.bytesRead;
    }
    if (offset !== stat.size) throw Error('Model file changed size while reading');
    return verifyTerraFluxModel(bytes.subarray(0, offset).toString('utf8'));
  } finally {
    await file.close();
  }
}

function gridFor(model) {
  const [room] = model.rooms;
  const placement = model.source.project.rooms?.[0]?.placement;
  if (model.rooms.length !== 1 || room.furniture.length ||
      room.walls.some(wall => wall.openings.length) || model.openingLinks.length ||
      (placement && (placement.x || placement.z || placement.rotation))) {
    throw Error('The receiver supports one unplaced room without openings or furniture');
  }

  const xs = new Set(room.floor.map(point => point.x));
  const zs = new Set(room.floor.map(point => point.z));
  const originEastM = Math.min(...xs);
  const originNorthM = -Math.max(...zs);
  const nx = Math.max(...xs) - originEastM;
  const ny = -Math.min(...zs) - originNorthM;
  if (room.floor.length !== 4 || xs.size !== 2 || zs.size !== 2 ||
      room.floor.some(point => point.y !== 0) || nx !== 6 || ny !== 4) {
    throw Error('The receiver requires one flat, axis-aligned 6 x 4 m floor');
  }
  return {nx, ny, originEastM, originNorthM, cellSizeM: 1, cellOrder: 'row-major-southwest', boundary: 'closed'};
}

function checkResult(result, grid) {
  const cells = grid.nx * grid.ny;
  const rainfall = capabilities.forcing.rainfallDepthM;
  const close = (actual, expected) => Number.isFinite(actual) && Math.abs(actual - expected) < 1e-12;
  if (!Array.isArray(result?.depthMetres) || result.depthMetres.length !== cells ||
      !result.depthMetres.every(value => close(value, rainfall)) ||
      !close(result.initialVolumeM3, 0) || !close(result.rainfallVolumeM3, cells * rainfall) ||
      !close(result.finalVolumeM3, cells * rainfall) || !close(result.balanceErrorM3, 0)) {
    throw Error('Native result did not match the closed-floor depth and water balance');
  }
}

function runNative(command, args, label, timeout) {
  const {signal} = controller;
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {detached: true, stdio: ['ignore', 'pipe', 'ignore']});
    const chunks = [];
    let size = 0;
    let failure;
    function stop(error) {
      failure ??= error;
      if (!child.pid) return;
      // The compiler can spawn subprocesses. Cancel its whole process group.
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') failure = error;
      }
    }
    const cancel = () => stop(Error(label + ' cancelled'));
    const timer = setTimeout(() => stop(Error(label + ' timed out')), timeout);
    signal.addEventListener('abort', cancel, {once: true});
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > 65536) stop(Error(label + ' exceeded the output limit'));
      else chunks.push(chunk);
    });
    child.on('error', () => { failure ??= Error(label + ' could not start'); });
    child.once('close', code => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      if (failure) reject(failure);
      else if (code !== 0) reject(Error(label + ' failed' + (code === null ? '' : ` (exit ${code})`)));
      else resolve(Buffer.concat(chunks).toString('utf8'));
    });
  });
}

async function simulate(modelPath, receiverPath) {
  const model = await readModel(modelPath);
  const grid = gridFor(model);
  const receiver = resolve(receiverPath);
  const {signal} = controller;
  const git = (...args) => run('git', ['-C', receiver, ...args], {signal, timeout: 5000});
  const head = await git('rev-parse', 'HEAD');
  const changes = await git('status', '--porcelain', '--untracked-files=no');
  if (head.stdout.trim() !== receiverCommit || changes.stdout.trim()) {
    throw Error('Use a clean checkout of the pinned TerraFlux Physics commit');
  }
  const workspace = await mkdtemp(join(tmpdir(), 'terratec-surface-water-'));
  try {
    const executable = join(workspace, 'surface-water');
    const bridge = fileURLToPath(new URL('../core/terraflux-surface-water.cpp', import.meta.url));
    await runNative('g++', [
      '-std=c++17', '-O2', '-I' + join(receiver, 'include'), bridge,
      join(receiver, 'src/weather/surface_water.cpp'), join(receiver, 'src/weather/surface_outlets.cpp'),
      '-o', executable
    ], 'TerraFlux receiver build', 60000);
    const stdout = await runNative(executable, [grid.nx, grid.ny, grid.originEastM, grid.originNorthM].map(String),
      'TerraFlux receiver', 5000);
    signal.throwIfAborted();
    let result;
    try {
      result = JSON.parse(stdout);
    } catch {
      throw Error('TerraFlux receiver returned invalid JSON');
    }
    checkResult(result, grid);
    const payload = {
      format: 'terratec-terraflux-surface-water-result', version: 1, scenario, receiverCommit,
      source: {modelSha256: model.modelSha256, projectSha256: model.source.sha256, roomId: model.rooms[0].id},
      grid, forcing: capabilities.forcing, result
    };
    return {...payload, resultSha256: createHash('sha256').update(JSON.stringify(payload)).digest('hex')};
  } finally {
    await rm(workspace, {recursive: true, force: true});
  }
}

process.once('SIGINT', interrupt);
try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--capabilities') console.log(JSON.stringify(capabilities, null, 2));
  else if (args.length === 2) console.log(JSON.stringify(await simulate(...args), null, 2));
  else throw Error('Usage: ' + usage);
} catch (error) {
  console.error(controller.signal.aborted ? 'Surface-water run cancelled' : error.message);
  process.exitCode = controller.signal.aborted ? 130 : 1;
} finally {
  process.removeListener('SIGINT', interrupt);
}
