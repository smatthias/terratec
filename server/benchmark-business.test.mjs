import test from 'node:test';
import assert from 'node:assert/strict';
import {distribution,breaches,limits,profiles} from '../scripts/benchmark-business.mjs';

test('nearest-rank latency reports the tail without mutating input',()=>{
  const times=Array.from({length:20},(_,i)=>20-i);
  assert.deepEqual(distribution(times),{samples:20,medianMs:10,p95Ms:19,maxMs:20});
  assert.equal(times[0],20);
  for(const invalid of [[],[NaN],[Infinity],[-1]])assert.throws(()=>distribution(invalid));
});

test('each workload enforces individual read, scheduling and memory ceilings',()=>{
  for(const {name} of profiles){
    const b=limits[name];
    const api=Object.fromEntries(['jobs','customers','sales','projects','management'].map(k=>[k,{p95Ms:b.routeMs}]));
    const scheduling={planning:{p95Ms:b.planMs},recovery:{p95Ms:b.recoveryMs}};
    const r={name,api,scheduling,peakMiB:b.peakMiB};
    assert.deepEqual(breaches(r),[]);
    api.sales.p95Ms++;
    assert.match(breaches(r)[0],/sales/);
    scheduling.planning.p95Ms++;
    scheduling.recovery.p95Ms=NaN;
    r.peakMiB++;
    assert.equal(breaches(r).length,4);
  }
});
