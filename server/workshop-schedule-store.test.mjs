import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {makeServer} from './index.mjs';
import {workshopScheduleStore} from './workshop-schedule-store.mjs';

test('schedule API preserves reservations across reloads and rejects conflicts', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'terratec-schedule-'));
  let server;
  let url;
  async function start() {
    server = makeServer({dataDir});
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${server.address().port}/api/workshops/schedule`;
  }
  async function stop() {
    if (server?.listening) await new Promise(resolve => server.close(resolve));
  }
  await start();
  t.after(async () => {
    await stop();
    await rm(dataDir, {recursive: true, force: true});
  });
  const put = input => fetch(url, {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(input)
  });
  const calendar = {workingDays: [1], closedDates: ['2026-12-14']};
  const resources = [
    {id: 'router', name: 'Router', kind: 'machine', calendar},
    {id: 'saw', name: 'Saw', kind: 'machine', calendar},
    {id: 'operator', name: 'Operator', kind: 'operator', calendar},
    {id: 'other', name: 'Other operator', kind: 'operator', calendar}
  ];
  const first = {
    id: 'first', jobId: 'job-1', date: '2026-12-07',
    startMinute: 480, endMinute: 540, machineId: 'router', operatorId: 'operator'
  };
  const second = {...first, id: 'second', jobId: 'job-2', startMinute: 540, endMinute: 600};
  const payload = {expectedRevision: 0, resources, reservations: [second, first]};
  const responses = await Promise.all([put(payload), put(payload)]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);

  const stored = await workshopScheduleStore(dataDir).read();
  assert.equal(stored.revision, 1);
  assert.deepEqual(stored.reservations, [second, first]);

  for (const change of [{machineId: 'saw'}, {operatorId: 'other'}]) {
    const overlap = {...second, ...change, startMinute: 539};
    assert.equal((await put({...payload, expectedRevision: 1, reservations: [overlap, first]})).status, 409);
  }
  assert.equal((await put({
    ...payload, expectedRevision: 1, reservations: [{...first, date: '2026-12-14'}]
  })).status, 400);
  assert.deepEqual(await (await fetch(url)).json(), stored);

  const previewInput = {
    windows: [
      {date: '2026-12-14', startMinute: 480, endMinute: 660},
      {date: '2026-12-07', startMinute: 470, endMinute: 660}
    ],
    jobs: [
      {jobId: 'planned-1', requiredMinutes: 45, machineId: 'router', operatorId: 'operator'},
      {jobId: 'planned-2', requiredMinutes: 30, machineId: 'saw', operatorId: 'operator'},
      {jobId: 'planned-3', requiredMinutes: 5, machineId: 'router', operatorId: 'operator'},
      {jobId: 'planned-4', requiredMinutes: 20, machineId: 'missing', operatorId: 'other'}
    ]
  };
  async function preview() {
    const response = await fetch(url + '/preview', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(previewInput)
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  const plan = await preview();
  assert.equal(plan.revision, stored.revision);
  assert.deepEqual(plan.jobs.map(job => [job.status, job.scheduledMinutes, job.remainingMinutes]), [
    ['scheduled', 45, 0],
    ['partial', 25, 5],
    ['unschedulable', 0, 5],
    ['unschedulable', 0, 20]
  ]);
  assert.deepEqual(plan.jobs[0].segments.map(({date, startMinute, endMinute}) =>
    [date, startMinute, endMinute]), [['2026-12-07', 470, 480], ['2026-12-07', 600, 635]]);
  assert.equal(plan.jobs[3].reason, 'resource-unavailable');
  await stop();
  await start();
  assert.deepEqual(await preview(), plan);
  assert.deepEqual(await workshopScheduleStore(dataDir).read(), stored);

  const file = join(dataDir, 'workshop-schedule.json');
  const backup = await readFile(file);
  await writeFile(file, '{broken');
  assert.equal((await fetch(url)).status, 422);
  assert.equal((await put({...payload, expectedRevision: 1})).status, 422);
  assert.equal(await readFile(file, 'utf8'), '{broken');
  const diagnostics = await (await fetch(new URL('/api/storage/check', url), {method: 'POST'})).json();
  assert.ok(diagnostics.issues.some(issue => issue.code === 'SCHEDULE_INVALID'));
  await writeFile(file, backup);
  await stop();
  await start();
  assert.deepEqual(await preview(), plan);
});
