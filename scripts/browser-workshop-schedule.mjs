import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';

export async function checkWorkshopSchedule(page, api, jobId) {
  async function get(path) {
    const response = await fetch(api + path);
    assert.ok(response.ok, `Could not read ${path}: ${response.status}`);
    return response.json();
  }

  const schedulePath = '/api/workshops/schedule';
  const capacityPath = '/api/workshops/capacity';
  const allocationPath = '/api/workshops/allocation';
  const originalCapacity = await get(capacityPath);
  const originalAllocation = await get(allocationPath);
  assert.ok(originalAllocation.revision > 0, 'Expected a saved sheet-capacity allocation');

  const toggle = page.getByRole('button', {name: 'Resource schedule', exact: true});
  await toggle.click();
  const panel = page.getByRole('region', {name: 'Resource schedule preview'});
  const edit = panel.getByRole('button', {name: 'Edit calendars and reservations'});
  await edit.click();
  const editor = panel.getByRole('form', {name: 'Resource calendars and reservations'});
  for (const [index, kind, name] of [[1, 'machine', 'Router'], [2, 'operator', 'Router operator']]) {
    await editor.getByRole('button', {name: 'Add resource', exact: true}).click();
    const row = editor.getByRole('group', {name: `Resource ${index}`, exact: true});
    await row.getByLabel('Resource name').fill(name);
    await row.getByRole('combobox', {name: 'Resource type'}).selectOption(kind);
    await row.getByLabel('Mon', {exact: true}).check();
    await row.getByLabel('Closed dates').fill('2026-12-14');
  }

  async function reserve(index, start, end) {
    await editor.getByRole('button', {name: 'Add reservation', exact: true}).click();
    const row = editor.getByRole('group', {name: `Reservation ${index}`, exact: true});
    await row.getByRole('combobox', {name: 'Job', exact: true}).selectOption(jobId);
    await row.getByRole('combobox', {name: 'Machine', exact: true}).selectOption({label: 'Router'});
    await row.getByRole('combobox', {name: 'Operator', exact: true}).selectOption({label: 'Router operator'});
    await row.getByLabel('UTC date').fill('2026-12-07');
    await row.getByLabel('Start time').fill(start);
    await row.getByLabel('End time').fill(end);
    return row;
  }

  const save = editor.getByRole('button', {name: 'Save calendars and reservations'});
  const savedNotice = panel.getByText('Calendars and reservations saved.', {exact: true});
  const alert = panel.getByRole('alert');
  await reserve(1, '08:00', '08:30');
  await save.click();
  await savedNotice.waitFor();
  const saved = await get(schedulePath);
  assert.equal(saved.revision, 1);
  assert.equal(saved.reservations.length, 1);
  assert.equal(saved.reservations[0].startMinute, 480);

  const draft = await reserve(2, '08:15', '08:45');
  await save.click();
  await alert.filter({hasText: 'Overlapping reservations'}).waitFor();
  assert.equal(await draft.getByLabel('Start time').inputValue(), '08:15');
  assert.deepEqual(await get(schedulePath), saved);

  await draft.getByLabel('Start time').fill('08:30');
  const competing = await fetch(api + schedulePath, {
    method: 'PUT',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({...saved, expectedRevision: saved.revision})
  });
  assert.equal(competing.status, 200);
  const advanced = await competing.json();
  await save.click();
  await alert.filter({hasText: 'Workshop schedule changed'}).waitFor();
  assert.deepEqual(await get(schedulePath), advanced);
  await editor.getByRole('button', {name: 'Discard edits and reload'}).click();
  await draft.waitFor({state: 'detached'});
  await reserve(2, '08:30', '08:45');
  await save.click();
  await savedNotice.waitFor();

  await toggle.click();
  await toggle.click();
  await edit.click();
  assert.equal(await draft.getByLabel('Start time').inputValue(), '08:30');
  await edit.click();

  const inputs = panel.getByRole('group', {name: 'Planning inputs', exact: true});
  await inputs.getByLabel('UTC date', {exact: true}).fill('2026-12-07');
  await inputs.getByLabel('Start time', {exact: true}).fill('08:00');
  const end = inputs.getByLabel('End time', {exact: true});
  await end.fill('09:00');
  await inputs.getByRole('button', {name: 'Add job', exact: true}).click();
  const job = inputs.getByRole('group', {name: 'Job priority 1'});
  await job.getByRole('combobox', {name: 'Job', exact: true}).selectOption(jobId);
  await job.getByRole('combobox', {name: 'Machine', exact: true}).selectOption({label: 'Router'});
  await job.getByRole('combobox', {name: 'Operator', exact: true}).selectOption({label: 'Router operator'});
  await job.getByLabel('Remaining work (minutes)').fill('30');
  const preview = inputs.getByRole('button', {name: 'Preview resource schedule'});
  const results = panel.getByRole('region', {name: 'Preview results'});
  await preview.click();
  const partial = results.getByRole('row').filter({hasText: 'Partial'});
  await partial.waitFor();
  assert.deepEqual((await partial.getByRole('cell').allTextContents()).slice(1), [
    'Partial', '15', '15', '2026-12-07 08:45–09:00'
  ]);
  await results.screenshot({path: 'test-results/workshop-resource-schedule.png'});
  await results.getByText('Workshop priorities and delivery',{exact:true}).click();
  await results.getByRole('button',{name:'Load job material requirements'}).click();
  const inputsStock=results.getByLabel(/available sheets/);
  await inputsStock.first().waitFor();
  for(const field of await inputsStock.all())await field.fill('10000');
  await results.getByRole('button',{name:'Compare dispatch plans'}).click();
  await results.getByText('15 min outstanding',{exact:true}).waitFor();
  assert.equal(await results.locator('figure').count(),2);
  await results.getByLabel('Priority (9 highest)').fill('8');
  await results.getByText('15 min outstanding',{exact:true}).waitFor({state:'hidden'});
  await end.fill('08:45');
  await results.waitFor({state: 'hidden'});
  await preview.click();
  const unschedulable = results.getByRole('row').filter({hasText: 'Unschedulable'});
  await unschedulable.waitFor();
  assert.deepEqual((await unschedulable.getByRole('cell').allTextContents()).slice(1), [
    'Unschedulable', '0', '30', 'None'
  ]);

  const after = await get(schedulePath);
  assert.equal(after.revision, 3);
  assert.equal(after.reservations.length, 2);
  assert.deepEqual(await get(capacityPath), originalCapacity);
  assert.deepEqual(await get(allocationPath), originalAllocation);
  await writeFile('test-results/workshop-resource-schedule.json', JSON.stringify({
    scheduleRevision: after.revision,
    retainedReservations: after.reservations.length,
    overlapRejected: true,
    staleWriteRecovered: true,
    partial: {scheduledMinutes: 15, remainingMinutes: 15},
    unschedulable: {scheduledMinutes: 0, remainingMinutes: 30},
    sheetCapacityRevision: originalCapacity.revision,
    allocationRevision: originalAllocation.revision
  }, null, 2) + '\n');
  await toggle.click();

  const dashboard=page.getByRole('button',{name:'Production dashboard',exact:true});
  await dashboard.click();
  const production=page.getByRole('region',{name:'Production dashboard',exact:true});
  await production.getByLabel('Planning date (UTC)').fill('2026-12-07');
  await production.getByText('45 min reserved',{exact:true}).waitFor();
  const checklist=production.getByText(/^Quality checks and rework/);
  await checklist.click();
  await production.getByLabel('Quality operator').fill('Test inspector');
  await production.getByLabel('Quality notes').fill('Trial');
  await production.getByLabel('Material lot',{exact:true}).fill('Lot-01');
  const pass=production.getByRole('button',{name:'Pass quality checklist'});
  assert.ok(await pass.isDisabled());
  for(const name of ['Dimensions','Material and grain','Machining','Surface and finish'])
    await production.getByLabel(name,{exact:true}).check();
  assert.ok(await pass.isEnabled());
  await checklist.click();
  await production.getByLabel('Inspector',{exact:true}).fill('Workshop fixture');
  const reject=production.getByRole('button',{name:'Record rejection'});
  assert.ok(await reject.isDisabled());
  await production.getByLabel('Inspection notes').fill('Rework edge');
  await reject.click();
  const count=production.getByTestId('inspection-count');
  await count.filter({hasText:'1 rejected'}).waitFor();
  await dashboard.click();
  await dashboard.click();
  await count.filter({hasText:'1 rejected'}).waitFor();
  await production.getByLabel('Inspector',{exact:true}).fill('Workshop fixture');
  await production.getByRole('button',{name:'Record pass'}).click();
  await count.filter({hasText:/^1\/\d+ passed · 0 rejected/}).waitFor();
  const download=page.waitForEvent('download');
  await production.getByRole('button',{name:'Export printable job sheet'}).click();
  const stream=await (await download).createReadStream();
  let sheet='';
  for await(const chunk of stream)sheet+=chunk.toString();
  assert.ok(sheet.includes('Rework edge')&&sheet.includes('Workshop fixture'));
  assert.deepEqual(await get(schedulePath),after);
  await dashboard.click();
}
