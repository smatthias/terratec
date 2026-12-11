import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {delimiter, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {exportTerraFluxModel} from '../shared/terraflux-model.mjs';

const [receiver, ...extra] = process.argv.slice(2);
if (!receiver || extra.length) {
  console.error('Usage: node scripts/check-terraflux-surface-water-recovery.mjs TERRAFLUX_CHECKOUT');
  process.exit(2);
}
const directory = await mkdtemp(join(tmpdir(), 'terratec-surface-water-recovery-'));
const scratch = join(directory, 'scratch');
const shims = join(directory, 'bin');
const marker = join(directory, 'receiver.pid');
const modelPath = join(directory, 'model.json');
const cli = fileURLToPath(new URL('./run-terraflux-surface-water.mjs', import.meta.url));
const children = new Set();

function start(mode) {
  const child = spawn(process.execPath, [cli, modelPath, resolve(receiver)], {
    env: {...process.env, TMPDIR: scratch,
      ...(mode && {PATH: shims + delimiter + process.env.PATH,
        TERRATEC_RECOVERY_MODE: mode, TERRATEC_RECOVERY_MARKER: marker})},
    stdio: ['ignore', 'pipe', 'pipe']
  });
  children.add(child);
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', data => { stdout += data; });
  child.stderr.on('data', data => { stderr += data; });
  const result = once(child, 'close').then(([code, signal]) => {
    children.delete(child);
    return {code, signal, stdout, stderr};
  });
  return {child, result};
}

async function waitForReceiver() {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    try {
      const pid = Number(await readFile(marker, 'utf8'));
      if (Number.isSafeInteger(pid) && pid > 0) return pid;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await delay(20);
  }
  throw Error('Fixture receiver did not start');
}

async function checkFailure(outcome, code, message) {
  assert.equal(outcome.signal, null);
  assert.equal(outcome.code, code, outcome.stderr);
  assert.equal(outcome.stdout, '', 'Interrupted or invalid run emitted partial output');
  assert.match(outcome.stderr, message);
  assert.deepEqual(await readdir(scratch), []);
}

try {
  await mkdir(scratch);
  await mkdir(shims);
  const fixture = JSON.parse(await readFile(new URL('../fixtures/terraflux-surface-water/project-v1.json', import.meta.url)));
  const model = await exportTerraFluxModel(fixture, '2026-12-07T06:00:00Z');
  await writeFile(modelPath, model);
  await writeFile(join(shims, 'g++'), `#!/bin/sh
set -eu
if [ "$TERRATEC_RECOVERY_MODE" = compile-failure ]; then exit 23; fi
if [ "$TERRATEC_RECOVERY_MODE" = compile-stall ]; then
  printf '%s\\n' "$$" > "$TERRATEC_RECOVERY_MARKER"
  exec sleep 30
fi
while [ "$1" != -o ]; do shift; done
out="$2"
cat > "$out" <<'RECEIVER'
#!/bin/sh
set -eu
case "$TERRATEC_RECOVERY_MODE" in
  invalid-output) printf '{'; exit 0 ;;
  native-failure) printf '{"partial":true}'; exit 24 ;;
  native-stall)
    printf '%s\\n' "$$" > "$TERRATEC_RECOVERY_MARKER"
    exec sleep 30
    ;;
  *) exit 25 ;;
esac
RECEIVER
chmod 700 "$out"
`, {mode: 0o700});

  const baseline = await start().result;
  assert.equal(baseline.code, 0, baseline.stderr);
  const {resultSha256, ...payload} = JSON.parse(baseline.stdout);
  const exported = JSON.parse(model);
  assert.equal(payload.source.modelSha256, exported.modelSha256);
  assert.equal(payload.source.projectSha256, exported.source.sha256);
  assert.equal(resultSha256, createHash('sha256').update(JSON.stringify(payload)).digest('hex'));
  assert.equal(payload.result.finalVolumeM3, 0.048);
  assert.deepEqual(await readdir(scratch), []);

  await checkFailure(await start('compile-failure').result, 1, /build failed \(exit 23\)/);
  await checkFailure(await start('native-failure').result, 1, /receiver failed \(exit 24\)/);
  await checkFailure(await start('invalid-output').result, 1, /invalid JSON/);
  await checkFailure(await start('native-stall').result, 1, /receiver timed out/);
  await rm(marker);

  for (const mode of ['compile-stall', 'native-stall']) {
    const attempt = start(mode);
    const pid = await waitForReceiver();
    assert.ok(attempt.child.kill('SIGINT'));
    await checkFailure(await attempt.result, 130, /run cancelled/);
    assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
    await rm(marker);
  }

  const replay = await start().result;
  assert.equal(replay.code, 0, replay.stderr);
  assert.equal(replay.stdout, baseline.stdout);
  assert.equal(await readFile(modelPath, 'utf8'), model);
  assert.deepEqual(await readdir(scratch), []);
  console.log(JSON.stringify({status: 'passed', resultSha256, byteIdenticalReplay: true,
    cleanWorkspace: true, modelUnchanged: true,
    rejected: ['compile-failure', 'native-failure', 'invalid-output', 'native-timeout'],
    cancelled: ['compile-stall', 'native-stall']}, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  for (const child of children) child.kill('SIGINT');
  await rm(directory, {recursive: true, force: true});
}
