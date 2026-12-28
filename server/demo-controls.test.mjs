import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDemo} from '../scripts/demo-seed.mjs';
import {controlPlans,controlsPage,projectCash} from '../scripts/demo-controls.mjs';
import {lifecycleAt} from '../scripts/demo-lifecycle.mjs';

const config={scenario:'business',count:17,seed:'workshop-01'};
const data=await controlPlans(config);
test('default controls match the saved scenario including custom demand',async()=>{
  const {manifest:m}=await generateDemo(config);
  const p=data.plans['17,mixed,180'];
  assert.deepEqual(p.lines,m.lifecycle.lines);
  assert.deepEqual(p.totals,m.recovery.totals);
  const s=m.commercial.summary;
  assert.deepEqual(projectCash(p.accounts,data.close,30,0),{received:s.paid,outstanding:s.balance,profit:s.actualProfit});
  assert.match(controlsPage(data),/17 selected|17" selected/);
});

test('outage presets change capacity without changing order demand',()=>{
  const deliveries=[];
  for(const key of ['50,none,180','50,mixed,180','50,machine,360']){
    const p=data.plans[key];
    assert.equal(p.lines.length,36);
    const start=lifecycleAt(p,p.start);
    deliveries.push(lifecycleAt(p,p.end).totals.delivered);
    assert.deepEqual(lifecycleAt(p,p.start),start);
  }
  assert.deepEqual(deliveries,[27,22,18]);
  assert.equal(data.plans['50,none,180'].totals.lost,0);
});

test('deposit and delay preserve invoice value and never change profit',()=>{
  for(const p of Object.values(data.plans)){
    const initial=projectCash(p.accounts,p.start,30,0);
    const end=projectCash(p.accounts,data.close,30,0);
    const delayed=projectCash(p.accounts,data.close,30,30);
    assert.equal(delayed.received,initial.received);
    assert.equal(delayed.profit,end.profit);
    assert.equal(initial.profit,0);
    assert.equal(end.received+end.outstanding,initial.received+initial.outstanding);
    assert.ok(projectCash(p.accounts,p.start,75,0).received>initial.received);
  }
});
