import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deliveryMargins} from '../shared/delivery-margins.mjs';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';

const row=(id,load=1)=>({id,name:id,site:'A',load,reason:'On time'});
const quote=(id,revenueCents=1000,costCents=800)=>({id,currency:'EUR',revenueCents,costCents});

test('freight allocation conserves every cent and breaks remainder ties by ID',()=>{
  const plan={rows:[row('c'),row('b'),row('a'),row('pending')],
    trips:[{site:'A',jobs:['c','b','a'],cents:100}]};
  const saved=structuredClone(plan);
  const report=deliveryMargins(plan,plan.rows.map(r=>quote(r.id)));
  assert.deepEqual(plan,saved);
  assert.equal(report.rows.find(r=>r.id==='a').freightCents,34);
  assert.equal(report.rows.find(r=>r.id==='b').freightCents,33);
  assert.equal(report.totals.freightCents,100);
  assert.equal(report.totals.marginCents,500);
  assert.equal(report.totals.revenueCents,3000);
  assert.equal(report.totals.pending,1);
  assert.equal(report.rows.at(-1).marginCents,null);
  assert.equal(report.rows.at(-1).belowTarget,null);
});

test('weights, negative contribution, zero revenue and exact target are explicit',()=>{
  const plan={rows:[row('a',1),row('b',3)],trips:[{site:'A',jobs:['a','b'],cents:100}]};
  const report=deliveryMargins(plan,[quote('a',0,10),quote('b',1000,775)]);
  assert.equal(report.rows[0].freightCents,25);
  assert.equal(report.rows[0].marginCents,-35);
  assert.equal(report.rows[0].marginBps,null);
  assert.equal(report.rows[0].belowTarget,true);
  assert.equal(report.rows[1].marginCents,150);
  assert.equal(report.rows[1].belowTarget,false);
  assert.equal(report.totals.marginCents,report.totals.revenueCents-report.totals.costCents-report.totals.freightCents);
});

test('duplicate assignments, missing quotes, mixed currency and precision overflow fail',()=>{
  const plan={rows:[row('a')],trips:[{site:'A',jobs:['a','a'],cents:100}]};
  assert.throws(()=>deliveryMargins(plan,[quote('a')]),/assignment/);
  assert.throws(()=>deliveryMargins(plan,[]),/job/);
  assert.throws(()=>deliveryMargins(plan,[{...quote('a'),currency:'USD'}]),/quote/);
  assert.throws(()=>deliveryMargins({rows:[row('a')],trips:[{site:'A',jobs:['a'],cents:Number.MAX_SAFE_INTEGER}]},
    [quote('a',0,Number.MAX_SAFE_INTEGER)]),/precision/);
});

test('seeded reports preserve fleet files and reconcile every trip cost',async()=>{
  const config=options(['--scenario','margins','--count','50']);
  const demo=await generateDemo(config);
  assert.deepEqual(demo.files,(await generateDemo({...config,scenario:'fleet'})).files);
  assert.deepEqual(demo.manifest.margins,(await generateDemo(config)).manifest.margins);
  const delivery=(await generateDemo({...config,scenario:'delivery'})).manifest.delivery;
  for(const key of ['small','large']){
    const r=demo.manifest.margins[key];
    assert.equal(r.rows.length,50);
    assert.equal(r.totals.covered+r.totals.pending,50);
    assert.equal(r.totals.freightCents,delivery[key].totals.cents);
    assert.equal(r.totals.marginCents,r.totals.quoteMarginCents-r.totals.freightCents);
    for(const trip of delivery[key].trips){
      assert.equal(r.rows.filter(row=>trip.jobs.includes(row.id)).reduce((n,row)=>n+row.freightCents,0),trip.cents);
    }
  }
});

test('temporary margins dashboard is served and linked',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-margins-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({scenario:'margins',count:12},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/margins.html/);
  const response=await fetch(demo.url+'/margins.html');
  assert.equal(response.status,200);
  assert.match(await response.text(),/After freight/);
});
