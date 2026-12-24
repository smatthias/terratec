import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultWorkshop,aisle,simulateWorkshop,alternatives,positionAt} from './workshop-twin.mjs';
import {generateCabinet,cabinetRecipe} from './cabinet-generator.mjs';
import {sheetReview} from './front-workshop.mjs';
import {productionPlan} from './cabinet-run.mjs';
const profile=source=>({source,stage:'Profile',minutes:10});
const plan={sequence:[profile('First'),profile('Second')]};
const settings=()=>({...defaultWorkshop(),positions:[0,12,1,2,3],setup:0,finish:1,speed:1});
test('aisles detour around obstacles and cannot wrap to the next row',()=>{
  const s=settings();
  s.positions=[11,2,12,3,4];
  assert.equal(aisle(s,0,2).length,13);
  s.positions=[0,12,2,3,4];s.blocked=[1];
  assert.equal(aisle(s,0,2),null);
  assert.throws(()=>simulateWorkshop(plan,s),/No aisle/);
  s.positions[1]=24;
  assert.equal(aisle(s,0,2).length,5);
});
test('batch movements, queue delay, utilisation and shift boundaries agree',()=>{
  const s={...settings(),shift:12};
  const r=simulateWorkshop(plan,s);
  assert.equal(r.distance,6);assert.equal(r.minutes,24);assert.equal(r.shifts,2);
  assert.equal(r.busiest,'Router');
  assert.equal(r.stats[1].wait,10);assert.equal(r.stats[1].busy,20);
  assert.equal(r.stats[0].busy,0);
  assert.deepEqual(positionAt(r.batches[0],.5),{kind:'To Router',xy:[1,.5]});
  assert.equal(positionAt(r.batches[1],5).kind,'Queue');
  assert.equal(positionAt(r.batches[1],11).kind,'Router');
  assert.equal(positionAt(r.batches[0],14).kind,'Delivered');
});
test('parallel router scenario moves queue to finishing without changing inputs',()=>{
  const s=settings(),before=structuredClone(s);
  const choices=alternatives(plan,s);
  assert.equal(choices[0].label,'Add one unit at Router');
  assert.equal(choices[0].saved,9);
  const faster=simulateWorkshop(plan,choices[0].settings);
  assert.equal(faster.minutes,15);
  assert.equal(faster.stats[2].wait,1);
  assert.deepEqual(s,before);
});
test('drilling both faces charges one station visit and batches without holes bypass drilling',()=>{
  const r=simulateWorkshop({sequence:[{source:'A',stage:'Drill A',drills:[{count:3}]},
    {source:'A',stage:'Drill B',drills:[{count:6}]},profile('A'),profile('B')]},{...settings(),setup:2});
  assert.equal(r.stats[0].busy,3.5);
  assert.equal(r.batches[0].holes,9);
  assert.equal(r.batches[1].events[0].to,2);
});
test('invalid layouts, timings and incomplete jobs are rejected',()=>{
  for(const patch of [{metres:-1},{speed:0},{shift:NaN},{capacity:[1,1,1.5]},{positions:[1,2,2,4,5]},{blocked:[13]},{blocked:[96]}])
    assert.throws(()=>simulateWorkshop(plan,{...defaultWorkshop(),...patch}));
  for(const value of [{blocked:true},{sequence:[]},{sequence:[{...profile('A'),minutes:0}]}])
    assert.throws(()=>simulateWorkshop(value,settings()));
});
test('cabinet production simulation accounts for every stock batch and panel',t=>{
  const recipe=cabinetRecipe(),p=generateCabinet(recipe),s=defaultWorkshop();
  const run=productionPlan(p,recipe,sheetReview(p,recipe,6,true),{name:'Example',diameter:6,step:5,feed:1000},[]);
  const r=simulateWorkshop(run,s),best=alternatives(run,s)[0];
  assert.equal(r.batches.length,run.purchased);
  assert.equal(r.batches.reduce((n,j)=>n+j.panels,0),p.panels.length);
  assert.equal(r.batches.reduce((n,j)=>n+j.holes,0),p.holes);
  assert.ok(Math.abs(r.stats[1].busy-run.minutes-run.purchased*s.setup)<1e-8);
  assert.ok(r.stats.every(st=>st.utilisation<=100));
  t.diagnostic(JSON.stringify({minutes:r.minutes,distance:r.distance,busiest:r.busiest,best:best.label,scenario:best.minutes}));
});
