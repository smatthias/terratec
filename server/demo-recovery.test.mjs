import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {validateWorkshopSchedule} from '../shared/workshop-schedule.mjs';

const config=options(['--scenario','recovery','--count','50']);
const {manifest:{recovery:r,fleet},files}=await generateDemo(config);
const schedule=JSON.parse(files.get('workshop-schedule.json'));
const minutes=list=>list.reduce((n,s)=>n+s.endMinute-s.startMinute,0);

test('injections repeat against the same fleet and skip idle sites',async()=>{
  assert.deepEqual((await generateDemo(config)).manifest.recovery,r);
  assert.deepEqual((await generateDemo({...config,scenario:'fleet'})).manifest.fleet,fleet);
  assert.deepEqual(new Set(r.events.map(e=>e.kind)),new Set(['Breakdown','Shortage','Absence']));
  assert.equal((await generateDemo({...config,count:1})).manifest.recovery.events.length,0);
});

test('recovery respects outages, qualifications, stock sizes, shifts and deadlines',()=>{
  validateWorkshopSchedule(schedule);
  const resources=new Map(fleet.fleet.map(x=>[x.id,x]));
  for(const row of r.rows){
    const e=r.events.find(x=>x.site===row.site);
    const slots=schedule.reservations.filter(s=>s.jobId===row.jobId);
    assert.equal(minutes(slots)+row.unfilled,row.requiredMinutes);
    assert.equal(minutes(row.kept)+row.lost,minutes(row.segments));
    assert.ok(row.recovered<=row.lost);
    if(!row.lost)assert.deepEqual(row.kept,row.segments);
    for(const [i,s] of slots.entries()){
      const prev=slots[i-1];
      assert.ok(!prev||prev.date<s.date||prev.date===s.date&&prev.endMinute<=s.startMinute);
      assert.ok(s.date<=row.dueDate);
      const m=resources.get(s.machineId),op=resources.get(s.operatorId);
      assert.ok(m.site===row.site&&op.site===row.site&&op.models.includes(m.model));
      assert.ok(s.startMinute>=op.startMinute&&s.endMinute<=op.endMinute);
      assert.ok(row.batches.every(b=>m.materials.includes(b.material)&&b.width<=m.width&&b.length<=m.length));
      if(e.date===s.date&&s.startMinute<e.endMinute&&s.endMinute>e.startMinute){
        assert.ok(![s.machineId,s.operatorId,...row.batches.map(b=>b.material)].includes(e.target));
      }
    }
  }
});

test('only newly incomplete quotes count towards residual exposure',()=>{
  const atRisk=r.rows.filter(j=>!j.remainingMinutes&&j.unfilled);
  const value=atRisk.reduce((sum,j)=>sum+JSON.parse(files.get('jobs/'+j.jobId+'.json')).revisions[0].quotes[0].costing.totalCents,0);
  assert.equal(value,r.totals.exposed-r.totals.protected);
  assert.equal(r.rows.reduce((n,j)=>n+j.unfilled,0),fleet.remaining+r.totals.lost-r.totals.recovered);
  assert.deepEqual(r.totals,{lost:1618,recovered:420,exposed:875195,protected:219389});
});

test('workspace serves the replacement bookings and links the original fleet',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-recovery-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo(config,web);
  t.after(demo.close);
  const saved=await (await fetch(demo.url+'/api/workshops/schedule')).json();
  assert.deepEqual(saved.reservations,schedule.reservations);
  assert.match(await (await fetch(demo.url)).text(),/recovery.html/);
  assert.match(await (await fetch(demo.url+'/recovery.html')).text(),/fleet.html/);
});
