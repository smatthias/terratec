import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {makeServer} from '../server/index.mjs';
import {MAX_WALLS} from '../shared/room-topology.mjs';

const workspace = await mkdtemp(join(tmpdir(), 'terratec-runtime-limits-'));
const dataDir = join(workspace, 'data');
const corePath = resolve(process.env.TERRATEC_CORE || 'build/terratec-core');

async function withServer(options, run) {
  const server = makeServer({dataDir, corePath, ...options});
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    return await run(async (path, method, body, expected) => {
      const start = performance.now();
      const response = await fetch(base + path, {
        method, signal: AbortSignal.timeout(10000),
        ...(body !== undefined && {headers: {'Content-Type': 'application/json'}, body})
      });
      const value = await response.json();
      assert.equal(response.status, expected, method + ' ' + path + ': ' + (value.error ?? ''));
      return {value, elapsedMs: Math.round((performance.now() - start) * 10) / 10};
    });
  } finally {
    if (server.listening) await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
}

function polygon(points) {
  const outline = Array.from({length: points}, (_, index) => {
    const angle = 2 * Math.PI * index / points;
    return {x: 8 * Math.cos(angle), z: 8 * Math.sin(angle)};
  });
  return {schemaVersion: 7, units: 'm', name: 'Runtime limits room', presets: [],
    room: {height: 3, outline, walls: outline.map((_, index) => ({id: 'wall-' + index})), openings: [], furniture: []}};
}

try {
  const timing = await withServer({}, async request => {
    const project = JSON.stringify(polygon(MAX_WALLS));
    const geometry = '/api/geometry';
    const projects = '/api/projects';
    const {value: saved} = await request(projects, 'POST', project, 201);
    const file = join(dataDir, 'projects', saved.id + '.json');
    const original = await readFile(file);
    const target = projects + '/' + saved.id;
    await request(target, 'PUT', '{', 400);
    await request(target, 'PUT', project.padEnd(65537, ' '), 413);
    await request(target, 'PUT', JSON.stringify(polygon(MAX_WALLS + 1)), 400);
    assert.deepEqual(await readFile(file), original);
    assert.deepEqual((await request(target, 'GET', undefined, 200)).value, saved);

    const exactLimit = project.padEnd(65536, ' ');
    const updated = (await request(target, 'PUT', exactLimit, 200)).value;
    assert.equal(updated.id, saved.id);
    assert.deepEqual(updated.project, saved.project);

    await request(geometry, 'POST', project, 200);
    const geometryTimes = [];
    for (let count = 0; count < 20; count++) {
      const response = await request(geometry, 'POST', project, 200);
      assert.ok(Math.abs(response.value.area - MAX_WALLS * 32 * Math.sin(2 * Math.PI / MAX_WALLS)) < 0.01);
      geometryTimes.push(response.elapsedMs);
    }
    geometryTimes.sort((a, b) => a - b);

    const schedule = '/api/workshops/schedule';
    const calendar = {workingDays: [1, 2, 3, 4, 5, 6, 7], closedDates: []};
    await request(schedule, 'PUT', JSON.stringify({
      expectedRevision: 0, resources: [
        {id: 'router', name: 'Router', kind: 'machine', calendar},
        {id: 'operator', name: 'Operator', kind: 'operator', calendar}
      ], reservations: []
    }), 200);
    const windows = Array.from({length: 31}, (_, index) => ({
      date: '2026-12-' + String(index + 1).padStart(2, '0'), startMinute: 480, endMinute: 960
    }));
    const jobs = Array.from({length: 128}, (_, index) => ({
      jobId: 'job-' + index, machineId: 'router', operatorId: 'operator', requiredMinutes: 120
    }));
    const preview = await request(schedule + '/preview', 'POST', JSON.stringify({windows, jobs}), 200);
    assert.equal(preview.value.jobs.filter(job => job.status === 'scheduled').length, 124);
    assert.equal(preview.value.jobs.filter(job => job.status === 'unschedulable').length, 4);

    return {geometry32Walls: {samples: 20, medianMs: Number(((geometryTimes[9] + geometryTimes[10]) / 2).toFixed(2)),
      p95Ms: geometryTimes[18]}, resourcePreview31Days128JobsMs: preview.elapsedMs};
  });

  const sleeper = join(workspace, 'slow-core');
  await writeFile(sleeper, '#!/bin/sh\nexec sleep 30\n', {mode: 0o700});
  const nativeTimeoutMs = await withServer({corePath: sleeper}, async request => {
    const response = await request('/api/geometry', 'POST', JSON.stringify(polygon(MAX_WALLS)), 503);
    assert.ok(response.elapsedMs >= 4500 && response.elapsedMs < 10000);
    await request('/api/health', 'GET', undefined, 200);
    return response.elapsedMs;
  });

  const occupied = join(workspace, 'occupied');
  await writeFile(occupied, 'preserve');
  await withServer({dataDir: occupied}, async request => {
    const failure = await request('/api/projects', 'POST', JSON.stringify(polygon(MAX_WALLS)), 503);
    assert.equal(failure.value.code, 'STORAGE_ENOTDIR');
    const diagnostics = await request('/api/storage/check', 'POST', undefined, 200);
    assert.equal(diagnostics.value.writable, false);
  });
  assert.equal(await readFile(occupied, 'utf8'), 'preserve');
  await rm(occupied);
  const recovered = await withServer({dataDir: occupied}, request =>
    request('/api/projects', 'POST', JSON.stringify(polygon(MAX_WALLS)), 201));
  await withServer({dataDir: occupied}, async request => {
    assert.deepEqual((await request('/api/projects/' + recovered.value.id, 'GET', undefined, 200)).value,
      recovered.value);
  });

  const source = await readFile(new URL('../server/index.mjs', import.meta.url));
  const peakNodeRssKiB = process.resourceUsage().maxRSS;
  // Regression budgets for this loopback drill leave headroom for shared CI runners.
  const budgets = {
    geometryP95Ms: {measured: timing.geometry32Walls.p95Ms, limit: 75},
    resourcePreviewMs: {measured: timing.resourcePreview31Days128JobsMs, limit: 200},
    peakNodeRssKiB: {measured: peakNodeRssKiB, limit: 192 * 1024}
  };
  const exceededBudgets = Object.entries(budgets)
    .filter(([, {measured, limit}]) => measured > limit)
    .map(([name]) => name);
  console.log(JSON.stringify({status: exceededBudgets.length ? 'failed' : 'passed',
    platform: process.platform, architecture: process.arch, node: process.version,
    sourceCommit: process.env.GITHUB_SHA ?? null, serverSha256: createHash('sha256').update(source).digest('hex'),
    peakNodeRssKiB, ...timing, nativeTimeoutMs, budgets, exceededBudgets,
    malformedAndOversizedPreserveStorage: true, exactProjectLimitAccepted: true,
    storageFaultPreservedFile: true, storageRecoveredAfterPathCorrection: true}, null, 2));
  if (exceededBudgets.length) {
    console.error('Runtime regression budgets exceeded: ' + exceededBudgets.join(', '));
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await rm(workspace, {recursive: true, force: true});
}
