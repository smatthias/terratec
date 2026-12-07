import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {constants} from 'node:fs';
import {mkdir, mkdtemp, open, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {makeServer} from '../server/index.mjs';
import {exportVolumeArchive, restoreVolumeArchive, verifyVolumeArchive} from '../server/volume-archive.mjs';

async function withServer(factory, dataDir, action) {
  const server = factory({dataDir});
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    return await action(async (path, method = 'GET', body) => {
      const response = await fetch(base + path, {
        method, signal: AbortSignal.timeout(6000),
        ...(body && {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})
      });
      const data = await response.json();
      assert.ok(response.ok, `${method} ${path} returned ${response.status}: ${data.error ?? ''}`);
      return data;
    });
  } finally {
    if (server.listening) await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
}

async function snapshot(request, paths) {
  return Promise.all(paths.map(path => request(path)));
}

async function readArchive(path) {
  const maxBytes = 128 * 1024 * 1024;
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    assert.ok(stat.isFile() && stat.size <= maxBytes, 'Use a regular archive file of at most 128 MiB');
    const data = Buffer.alloc(stat.size);
    for (let offset = 0; offset < data.length;) {
      const {bytesRead} = await handle.read(data, offset, data.length - offset, offset);
      assert.ok(bytesRead, 'Archive changed while reading');
      offset += bytesRead;
    }
    const after = await handle.stat();
    assert.equal(after.size, stat.size, 'Archive size changed while reading');
    assert.equal(after.mtimeMs, stat.mtimeMs, 'Archive changed while reading');
    return data;
  } finally {
    await handle.close();
  }
}

async function retainedPaths(request, manifest) {
  const collections = ['projects', 'jobs', 'customers'];
  const paths = [];
  const counts = {};
  const files = new Set(manifest.entries.filter(entry => entry.type === 'file').map(entry => entry.path));
  let timelines = 0;
  for (const collection of collections) {
    const endpoint = '/api/' + collection;
    const records = await request(endpoint);
    assert.ok(Array.isArray(records), 'Expected a collection response for ' + endpoint);
    const ids = records.map(record => record.id);
    const archivedIds = [...files].flatMap(path => {
      const match = /^(projects|jobs|customers)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.json$/.exec(path);
      return match?.[1] === collection ? [match[2]] : [];
    });
    assert.ok(isDeepStrictEqual([...ids].sort(), archivedIds.sort()), 'Archive IDs differ from ' + endpoint);
    counts[collection] = ids.length;
    paths.push(endpoint);
    for (const id of ids) {
      paths.push(endpoint + '/' + id);
      if (collection === 'projects' && files.has(`projects/${id}.timeline.json`)) {
        paths.push(endpoint + '/' + id + '/timeline');
        timelines++;
      }
    }
  }
  if (files.has('project.json')) paths.push('/api/project');
  assert.ok(Object.values(counts).some(Boolean) || files.has('project.json'), 'Archive contains no recognized records');
  const stores = [];
  for (const [file, endpoint] of [
    ['workshop-capacity.json', '/api/workshops/capacity'],
    ['workshop-allocation.json', '/api/workshops/allocation'],
    ['billing-reference.json', '/api/billing/reference']
  ]) {
    if (files.has(file)) {
      paths.push(endpoint);
      stores.push(file);
    }
  }
  return {paths, counts, timelines, stores};
}

async function checkRetained(archivePath, oldServer, oldCommit, {historical, upgraded, rollback}) {
  const archive = await readArchive(archivePath);
  const manifest = verifyVolumeArchive(archive);
  await restoreVolumeArchive(historical, archive);
  const baseline = await withServer(oldServer, historical, async request => {
    const recognized = await retainedPaths(request, manifest);
    return {...recognized, records: await snapshot(request, recognized.paths)};
  });

  await restoreVolumeArchive(upgraded, archive);
  await withServer(makeServer, upgraded, async request => {
    assert.ok(isDeepStrictEqual(await snapshot(request, baseline.paths), baseline.records),
      'API responses differ from the original release');
  });
  assert.equal(verifyVolumeArchive(await exportVolumeArchive(upgraded)).sha256, manifest.sha256,
    'Upgrade startup or API reads changed stored bytes');

  await restoreVolumeArchive(rollback, archive);
  await withServer(oldServer, rollback, async request => {
    assert.ok(isDeepStrictEqual(await snapshot(request, baseline.paths), baseline.records),
      'API responses differ from the original release');
  });
  assert.equal(verifyVolumeArchive(await exportVolumeArchive(rollback)).sha256, manifest.sha256);
  console.log(JSON.stringify({status: 'passed', mode: 'retained-archive', oldCommit,
    files: manifest.fileCount, archiveManifestSha256: manifest.sha256,
    records: baseline.counts, timelines: baseline.timelines, additionalStores: baseline.stores,
    originalRecordsReadAfterUpgrade: true, upgradeReadByteIdentical: true, rollbackByteIdentical: true}, null, 2));
}

async function check(previousDirectory, archivePath) {
  const previous = resolve(previousDirectory);
  const oldCommit = execFileSync('git', ['-C', previous, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
  assert.equal(execFileSync('git', ['-C', previous, 'status', '--porcelain', '--untracked-files=no'],
    {encoding: 'utf8'}), '', 'Use a clean older checkout');
  const oldServer = (await import(pathToFileURL(join(previous, 'server/index.mjs')).href)).makeServer;
  const workspace = await mkdtemp(join(tmpdir(), 'terratec-compatibility-'));
  const historical = join(workspace, 'historical');
  const upgraded = join(workspace, 'upgraded');
  const rollback = join(workspace, 'rollback');

  try {
    await Promise.all([historical, upgraded, rollback].map(directory => mkdir(directory)));
    if (archivePath) {
      await checkRetained(archivePath, oldServer, oldCommit, {historical, upgraded, rollback});
      return;
    }
    const {createTimeline, appendVersion} = await import(pathToFileURL(join(previous, 'shared/timeline.mjs')).href);
    const {paths, original} = await withServer(oldServer, historical, async request => {
      const project = await request('/api/projects', 'POST', {
        schemaVersion: 1, units: 'm', name: 'Compatibility workshop',
        room: {width: 6, depth: 4, height: 3, furniture: [{
          id: 'cabinet', name: 'Cabinet', type: 'cabinet', width: 0.9, height: 1.2,
          depth: 0.5, thickness: 0.018, shelves: 1, x: 0, z: 0, rotation: 0
        }]}
      });
      const customer = await request('/api/customers', 'POST', {name: 'Compatibility customer'});
      const job = await request('/api/jobs', 'POST', {name: 'Compatibility job', project: project.project});
      const paths = [
        '/api/projects/' + project.id,
        '/api/projects/' + project.id + '/timeline',
        '/api/jobs/' + job.id,
        '/api/customers/' + customer.id
      ];
      const next = await request(paths[0], 'PUT', {...project.project, name: 'Reviewed workshop'});
      const start = createTimeline(project.project, {at: '2026-12-01T10:00:00Z'});
      const timeline = appendVersion(start, project.project, next.project,
        {at: '2026-12-01T11:00:00Z', label: 'Reviewed name'});
      await request(paths[1], 'PUT', timeline);
      await request(paths[2] + '/revisions', 'POST', {expectedRevision: 1, project: next.project});
      await request(paths[3], 'PUT', {...customer, expectedVersion: 1, notes: 'Historical update'});
      return {paths, original: await snapshot(request, paths)};
    });

    assert.equal(original[1].entries.length, 2);
    assert.equal(original[2].revisions.length, 2);
    assert.equal(original[3].version, 2);
    const archive = await exportVolumeArchive(historical);
    const initial = verifyVolumeArchive(archive);
    assert.equal(initial.fileCount, 4);
    await restoreVolumeArchive(upgraded, archive);

    await withServer(makeServer, upgraded, async request => {
      assert.deepEqual(await snapshot(request, paths), original);
      const project = await request(paths[0], 'PUT', {...original[0].project, name: 'Edited after upgrade'});
      const customer = await request(paths[3], 'PUT', {...original[3], expectedVersion: 2, notes: 'Edited after upgrade'});
      const job = await request(paths[2] + '/revisions', 'POST', {expectedRevision: 2, project: project.project});
      assert.equal(project.id, original[0].id);
      assert.equal(customer.id, original[3].id);
      assert.equal(customer.version, 3);
      assert.equal(job.id, original[2].id);
      assert.equal(job.revisions.length, 3);
      assert.deepEqual(job.revisions.slice(0, 2), original[2].revisions);
      assert.deepEqual(await request(paths[1]), original[1]);
    });
    assert.notEqual(verifyVolumeArchive(await exportVolumeArchive(upgraded)).sha256, initial.sha256);

    await restoreVolumeArchive(rollback, archive);
    assert.equal(verifyVolumeArchive(await exportVolumeArchive(rollback)).sha256, initial.sha256);
    await withServer(oldServer, rollback, async request => {
      assert.deepEqual(await snapshot(request, paths), original);
    });
    console.log(JSON.stringify({status: 'passed', oldCommit, files: initial.fileCount,
      originalManifestSha256: initial.sha256, historicalProjectVersions: original[1].entries.length,
      historicalJobRevisions: original[2].revisions.length, historicalCustomerVersion: original[3].version,
      originalRecordsReadAfterUpgrade: true, idsPreservedAfterEdits: true, rollbackByteIdentical: true}, null, 2));
  } finally {
    await rm(workspace, {recursive: true, force: true});
  }
}

try {
  const [previous, archive, ...extra] = process.argv.slice(2);
  if (!previous || extra.length) {
    throw Error('Usage: node scripts/check-release-compatibility.mjs OLDER_CHECKOUT [RETAINED_ARCHIVE]');
  }
  await check(previous, archive);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
