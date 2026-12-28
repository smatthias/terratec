import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {createSandbox} from '../scripts/demo-seed.mjs';
import {evidence,evidencePage} from '../scripts/demo-evidence.mjs';

async function fixture(t){
  const demo=await createSandbox({scenario:'business'});
  t.after(()=>rm(demo.root,{recursive:true,force:true}));
  return demo;
}

test('download matches the validation snapshot and keeps acceptance separate',async t=>{
  const demo=await fixture(t);
  const report=await evidence(demo);
  assert.ok(report.passed);
  assert.equal(report.checks.length,6);
  assert.equal(report.acceptance.stages.length,18);
  assert.equal(report.acceptance.accepted,12);
  assert.equal(report.acceptance.milestone.accepted,0);
  const payload=evidencePage(report).match(/charset=utf-8,([^"]+)"/)[1];
  assert.deepEqual(JSON.parse(decodeURIComponent(payload)),report);
});

test('tampered payments and missing bookings fail independently',async t=>{
  const demo=await fixture(t);
  const before=await evidence(demo);
  for(const name of ['sales-orders','workshop-schedule']){
    const path=join(demo.dataDir,name+'.json');
    const data=JSON.parse(await readFile(path));
    if(data.orders)data.orders[0].payments[0].amount++;
    else data.reservations.pop();
    await writeFile(path,JSON.stringify(data));
  }
  const after=await evidence(demo);
  assert.equal(after.passed,false);
  assert.deepEqual(after.checks.filter(c=>!c.pass).map(c=>c.name),
    ['Seed file checksums','Reservations and backlog','Invoices and receipts']);
  assert.deepEqual(after.acceptance,before.acceptance);
});

test('premature delivery and excess recovery cannot pass',async t=>{
  const demo=await fixture(t);
  const line=demo.manifest.lifecycle.lines.find(l=>l.arrival);
  line.arrival=line.passed-1;
  demo.manifest.recovery.rows[0].recovered+=1000;
  const report=await evidence(demo);
  assert.equal(report.passed,false);
  assert.deepEqual(report.checks.filter(c=>!c.pass).map(c=>c.name),
    ['Interrupted and restored minutes','Quality before delivery']);
});
