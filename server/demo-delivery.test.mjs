import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {deliveryPlan} from '../shared/delivery-plan.mjs';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';

const line=(id,load,passed=500,site='A')=>({id,name:id,site,due:1440,sheets:Array(load).fill('oak'),passed});

test('dispatch respects inspection, capacity, site boundaries and exclusive due dates',()=>{
  const lines=[line('a',6),line('b',4),line('c',2),line('d',2,541),line('e',1,500,'B'),
    line('oversize',9),line('unfinished',1,undefined)];
  delete lines.at(-1).passed;
  const saved=structuredClone(lines);
  const p=deliveryPlan(lines,{start:0,days:2});
  assert.deepEqual(lines,saved);
  assert.deepEqual(p.trips[0].jobs,['a','c']);
  assert.equal(p.rows.find(r=>r.id==='d').departure,1980);
  assert.equal(p.rows.find(r=>r.id==='d').reason,'Late');
  assert.equal(p.rows.find(r=>r.id==='oversize').reason,'Exceeds vehicle capacity');
  assert.equal(p.rows.find(r=>r.id==='unfinished').reason,'Awaiting production and inspection');
  assert.equal(p.totals.scheduled+p.totals.unassigned,lines.length);
  assert.equal(p.totals.cents,p.trips.length*12000);
  for(const trip of p.trips){
    assert.ok(trip.load<=trip.capacity);
    assert.ok(trip.jobs.every(id=>p.rows.find(r=>r.id===id).site===trip.site));
  }
  const boundary=line('boundary',1);boundary.due=780;
  assert.equal(deliveryPlan([boundary],{start:0}).totals.late,1);
});

test('horizon exhaustion stays explicit and invalid settings fail',()=>{
  assert.equal(deliveryPlan([line('late',1,541)],{start:0,days:1}).totals.unassigned,1);
  assert.throws(()=>deliveryPlan([],{start:1}),/settings/);
  assert.throws(()=>deliveryPlan([],{start:0,capacity:0}),/settings/);
  assert.throws(()=>deliveryPlan([line('a',1),line('a',1)],{start:0}),/job/);
});

test('seeded delivery replay preserves saved fleet data and reconciles every job',async()=>{
  const config=options(['--scenario','delivery','--count','50']);
  const demo=await generateDemo(config);
  assert.deepEqual(demo.files,(await generateDemo({...config,scenario:'fleet'})).files);
  assert.deepEqual(demo.manifest.delivery,(await generateDemo(config)).manifest.delivery);
  for(const p of [demo.manifest.delivery.small,demo.manifest.delivery.large]){
    assert.equal(p.rows.length,50);
    const assigned=p.trips.flatMap(t=>t.jobs);
    assert.equal(new Set(assigned).size,assigned.length);
    assert.equal(assigned.length,p.totals.scheduled);
    assert.ok(p.rows.every(r=>r.arrival===null||r.departure>=r.ready));
  }
});

test('temporary delivery dashboard is served and linked from the workspace',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-delivery-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({scenario:'delivery',count:12},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/delivery.html/);
  const response=await fetch(demo.url+'/delivery.html');
  assert.equal(response.status,200);
  assert.match(await response.text(),/Quality passed UTC/);
});
