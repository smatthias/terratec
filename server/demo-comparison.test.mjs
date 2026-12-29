import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {scenarioComparison} from '../shared/scenario-comparison.mjs';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';

const row=(id,freightCents,revenueCents=1000)=>({id,name:id,site:'A',status:freightCents===null?'Pending':'On time',
  revenueCents,costCents:500,freightCents});
const fixture=()=>({small:{rows:[row('a',200),row('b',100,99999),row('c',null),row('d',null)]},
  large:{rows:[row('d',null),row('c',100),row('b',null,99999),row('a',100)]}});

test('all money totals cover identical jobs even when full-plan coverage differs',()=>{
  const data=fixture(),saved=structuredClone(data),report=scenarioComparison(data);
  assert.deepEqual(data,saved);
  assert.deepEqual(report.commonIds,['a']);
  assert.deepEqual(report.coverage.map(r=>r.group),['Common','8-unit only','16-unit only','Pending both']);
  assert.equal(report.scenarios.length,4);
  for(const s of report.scenarios){
    assert.equal(s.covered,2);
    assert.equal(s.pending,2);
    assert.equal(s.totals.jobs,1);
    assert.deepEqual(s.rows.map(r=>r.id),['a']);
    assert.equal(s.totals.currentNetCents,s.discountBps?900:1000);
    assert.equal(s.totals.currentMarginCents,s.totals.currentNetCents-500-s.totals.freightCents);
  }
  assert.equal(report.scenarios[0].totals.freightCents,200);
  assert.equal(report.scenarios[2].totals.freightCents,100);
  assert.equal(report.scenarios[0].totals.currentMarginCents,300);
  assert.equal(report.scenarios[2].totals.currentMarginCents,400);
});

test('no common costed jobs leaves comparisons empty without reassigning pending costs',()=>{
  const data={small:{rows:[row('a',100),row('b',null)]},large:{rows:[row('a',null),row('b',100)]}};
  const r=scenarioComparison(data);
  assert.deepEqual(r.commonIds,[]);
  for(const s of r.scenarios){
    assert.equal(s.rows.length,0);
    assert.equal(s.covered,1);
    assert.equal(s.totals.currentMarginCents,0);
    assert.equal(s.totals.suggestedMarginCents,0);
  }
});

test('comparisons reject mismatched jobs and quote sources',()=>{
  const missing=fixture();missing.large.rows.pop();
  assert.throws(()=>scenarioComparison(missing),/job sets/);
  const altered=fixture();altered.large.rows.at(-1).costCents++;
  assert.throws(()=>scenarioComparison(altered),/quote sources/);
  const identity=fixture();identity.large.rows.at(-1).id='replacement';
  assert.throws(()=>scenarioComparison(identity),/quote sources/);
  assert.throws(()=>scenarioComparison(fixture(),{targetBps:10000}),/0 to 50/);
});

test('seeded comparison preserves saved data and all common totals reconcile',async()=>{
  const config=options(['--scenario','comparison','--count','50']);
  const demo=await generateDemo(config);
  assert.deepEqual(demo.files,(await generateDemo({...config,scenario:'fleet'})).files);
  assert.deepEqual(demo.manifest.margins,(await generateDemo({...config,scenario:'margins'})).manifest.margins);
  const report=scenarioComparison(demo.manifest.margins,{targetBps:2500});
  assert.equal(report.jobs,50);
  assert.ok(report.commonIds.length>0);
  for(const s of report.scenarios){
    assert.equal(s.totals.jobs,report.commonIds.length);
    for(const key of ['freightCents','currentNetCents','currentMarginCents','suggestedNetCents','suggestedMarginCents','increaseCents'])
      assert.equal(s.totals[key],s.rows.reduce((n,r)=>n+r[key],0));
    assert.ok(s.rows.every(r=>BigInt(r.suggestedMarginCents)*10000n>=BigInt(r.suggestedNetCents)*2500n));
  }
});

test('temporary comparison dashboard serves coverage details and supporting margins',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-comparison-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({scenario:'comparison',count:12},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/comparison.html/);
  const response=await fetch(demo.url+'/comparison.html');
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/Same-job comparison/);
  assert.match(html,/No common costed jobs/);
  assert.match(html,/id="resetComparison"/);
  assert.equal((await fetch(demo.url+'/margins.html')).status,200);
});
