import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {validateWorkshopSchedule} from '../shared/workshop-schedule.mjs';

const config=options(['--scenario','optimize','--count','50']);
const run=scenario=>generateDemo({...config,scenario});
const schedule=d=>validateWorkshopSchedule(JSON.parse(d.files.get('workshop-schedule.json')));
const base=await run('recovery'),fixed=await run('fill'),flex=await run('optimize');

test('optimizer compares identical incidents and preserves committed slots',async()=>{
  assert.deepEqual((await run('optimize')).manifest,flex.manifest);
  for(const d of [fixed,flex]){
    assert.deepEqual(d.manifest.recovery,base.manifest.recovery);
    const saved=schedule(d).reservations;
    for(const slot of schedule(base).reservations){
      const job=d.manifest.recovery.rows.find(j=>j.jobId===slot.jobId);
      if(d===fixed||!job.unfilled)assert.deepEqual(saved.find(s=>s.id===slot.id),slot);
    }
  }
});

test('flexible planning exposes tradeoffs and does not lose site capacity',()=>{
  const {rows,totals,sites}=flex.manifest.optimization;
  assert.deepEqual(totals,{before:28,after:32,minutes:110,remaining:3504});
  assert.deepEqual(fixed.manifest.optimization.totals,flex.manifest.optimization.fixed);
  assert.equal(rows.filter(r=>r.remainingMinutes>r.unfilled).length,4);
  for(const site of sites){
    const floor=fixed.manifest.optimization.sites.find(s=>s.site===site.site);
    assert.ok(site.minutes>=floor.minutes&&site.completed>=floor.completed);
  }
});

test('all optimized bookings respect outages, shifts, capabilities and demand',async()=>{
  for(const d of [fixed,flex,await generateDemo({...config,seed:'alternate'}),await generateDemo({...config,count:1})]){
    const slots=schedule(d).reservations;
    const resources=new Map(d.manifest.fleet.fleet.map(x=>[x.id,x]));
    for(const j of d.manifest.optimization.rows){
      const scheduled=slots.filter(s=>s.jobId===j.jobId);
      assert.equal(scheduled.reduce((n,s)=>n+s.endMinute-s.startMinute,0)+j.remainingMinutes,j.requiredMinutes);
      for(const [i,s] of j.segments.entries()){
        const prev=j.segments[i-1];
        assert.ok(!prev||prev.date<s.date||prev.date===s.date&&prev.endMinute<=s.startMinute);
        assert.ok(s.date<=j.dueDate);
        const m=resources.get(s.machineId),op=resources.get(s.operatorId);
        assert.ok(m.site===j.site&&op.site===j.site&&op.models.includes(m.model));
        assert.ok(s.startMinute>=op.startMinute&&s.endMinute<=op.endMinute);
        assert.ok(j.batches.every(b=>m.materials.includes(b.material)&&b.width<=m.width&&b.length<=m.length));
        for(const e of d.manifest.recovery.events.filter(e=>e.site===j.site&&e.date===s.date)){
          if(e.startMinute<s.endMinute&&e.endMinute>s.startMinute)
            assert.ok(![s.machineId,s.operatorId,...j.batches.map(b=>b.material)].includes(e.target));
        }
      }
    }
  }
});

test('temporary resource schedule contains the optimized bookings',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-opt-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo(config,web);
  t.after(demo.close);
  const saved=await (await fetch(demo.url+'/api/workshops/schedule')).json();
  assert.deepEqual(saved.reservations,schedule(flex).reservations);
  assert.match(await (await fetch(demo.url)).text(),/optimization.html/);
  assert.match(await (await fetch(demo.url+'/optimization.html')).text(),/Only jobs losing time/);
});
