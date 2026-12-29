import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {collectPhase4,checkPhase4,phase4Report,phase4Page} from '../scripts/phase4-validation.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {generateDemo} from '../scripts/demo-seed.mjs';

const scenes=await collectPhase4({seed:'validation-01',count:12});

test('all phase IV consistency checks pass without promoting formal acceptance',async()=>{
  const report=await phase4Report(scenes);
  assert.equal(report.passed,true);
  assert.equal(report.checks.length,10);
  assert.ok(report.checks.every(c=>c.pass));
  assert.equal(report.count,12);
  assert.equal(report.seed,'validation-01');
  assert.equal(Object.keys(report.snapshots).length,11);
  assert.ok(Object.values(report.snapshots).every(s=>/^[a-f0-9]{64}$/.test(s)));
  assert.equal(report.acceptance.total,18);
  assert.equal(report.acceptance.accepted,report.acceptance.stages.filter(s=>s.status==='accepted').length);
  assert.equal(report.acceptance.stages.find(s=>s.id==='R15').status,'open');
  assert.deepEqual(report,await phase4Report(scenes));
});

test('changed saved job bytes fail source preservation and the overall report',async()=>{
  const changed=structuredClone(scenes);
  const path=[...changed.stress.files.keys()].find(p=>p.startsWith('jobs/'));
  changed.stress.files.set(path,'{}\n');
  const report=await phase4Report(changed);
  assert.equal(report.passed,false);
  assert.equal(report.checks.find(c=>c.name==='Source data preservation').pass,false);
  assert.notEqual(report.acceptance.stages.find(s=>s.id==='R17').status,'accepted');
});

test('corrupt capacity and freight totals fail independent checks',()=>{
  const changed=structuredClone(scenes);
  const plan=changed.delivery.manifest.delivery.small;
  assert.ok(plan.trips.length>0);
  plan.trips[0].load=plan.trips[0].capacity+1;
  changed.margins.manifest.margins.small.totals.freightCents++;
  const checks=checkPhase4(changed);
  assert.equal(checks.find(c=>c.name==='Delivery respects capacity and quality release').pass,false);
  assert.equal(checks.find(c=>c.name==='Allocated freight reconciles to every trip').pass,false);
});

test('CLI emits a successful standalone JSON report and rejects invalid scope',()=>{
  const script=fileURLToPath(new URL('../scripts/phase4-validation.mjs',import.meta.url));
  const report=JSON.parse(execFileSync(process.execPath,[script,'--count','1'],{encoding:'utf8',timeout:30000}));
  assert.equal(report.passed,true);
  assert.equal(report.count,1);
  assert.throws(()=>execFileSync(process.execPath,[script,'--scenario','stress'],{stdio:'pipe',timeout:10000}),/Command failed/);
});

test('temporary dashboard exposes matching JSON and leaves the baseline workspace unchanged',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-phase4-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({scenario:'phase4',count:3},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/phase4.html/);
  const response=await fetch(demo.url+'/phase4.json');
  assert.equal(response.status,200);
  const report=await response.json();
  assert.equal(report.passed,true);
  assert.equal(report.count,3);
  const html=await (await fetch(demo.url+'/phase4.html')).text();
  assert.equal(html,phase4Page(report));
  assert.match(html,/not physical CNC evidence/);
  assert.match(html,/Download JSON report/);
  const baseline=await generateDemo({scenario:'fleet',count:3});
  const saved=await (await fetch(demo.url+'/api/workshops/schedule')).json();
  assert.deepEqual(saved.reservations,JSON.parse(baseline.files.get('workshop-schedule.json')).reservations);
});
