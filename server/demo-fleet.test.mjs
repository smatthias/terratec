import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {planFleet,fleetRequest} from '../scripts/demo-fleet.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {validateWorkshopSchedule} from '../shared/workshop-schedule.mjs';

const config={scenario:'fleet'};
test('fleet plan is reproducible and removing downtime recovers synthetic capacity',async()=>{
  assert.deepEqual(options(['--scenario','fleet']),config);
  const a=await generateDemo(config);
  assert.deepEqual(a,await generateDemo(config));
  const {fleet,rows,baselineRemaining,remaining}=a.manifest.fleet;
  assert.equal(fleet.filter(r=>r.kind==='machine').length,30);
  assert.equal(fleet.filter(r=>r.kind==='operator').length,20);
  assert.equal(new Set(fleet.map(r=>r.site)).size,10);
  assert.ok(remaining>baselineRemaining);
  assert.ok(rows.some(j=>j.reason==='Machine unavailable'&&!j.baselineRemaining));
  assert.ok(fleet.some(r=>r.reason==='Breakdown'));
  assert.ok(fleet.some(r=>r.reason==='Leave'));
});
test('machine, shift and capability failures stay distinct and never produce invalid bookings',async()=>{
  const {manifest}=await generateDemo({...config,count:1});
  const {fleet,rows:[job]}=manifest.fleet;
  const check=(request,resources=fleet)=>planFleet([request],resources).rows[0];
  assert.equal(check({...job,batches:[{material:'oak',length:4000,width:900}]}).reason,'No compatible CNC');
  assert.equal(check({...job,batches:[{material:'metal',length:400,width:900}]}).reason,'No compatible CNC');
  assert.equal(check({...job,dueDate:'2026-12-24'},fleet.filter(r=>r.kind==='machine')).reason,'No qualified shift');
  assert.equal(check({...job,dueDate:'2026-12-24'},fleet.map(r=>({...r,models:[]}))).reason,'No qualified shift');
  assert.equal(check({...job,dueDate:'2026-12-24',requiredMinutes:9999}).remainingMinutes,9999-480);
  assert.throws(()=>fleetRequest({revisions:[{status:'planned',manifest:{},fulfilment:{status:'assigned'}}]}),/reviewed/);
});
test('full fleet respects qualification, shift boundaries, workshop, stock, deadlines and overlap rules',async()=>{
  const {files,manifest:{fleet:{fleet,rows}}}=await generateDemo({...config,count:50,seed:'capacity-test'});
  const schedule=validateWorkshopSchedule(JSON.parse(files.get('workshop-schedule.json')));
  const lookup=new Map(fleet.map(r=>[r.id,r]));
  assert.equal(rows.length,50);
  assert.ok(rows.some(j=>j.remainingMinutes>0&&j.segments.length));
  for(const row of rows){
    const job=JSON.parse(files.get('jobs/'+row.jobId+'.json'));
    assert.equal(row.site,job.revisions[0].fulfilment.workshop);
    const slots=schedule.reservations.filter(s=>s.jobId===row.jobId);
    assert.deepEqual(slots.map(({id,jobId,...rest})=>rest),row.segments);
    assert.equal(slots.reduce((sum,s)=>sum+s.endMinute-s.startMinute,0)+row.remainingMinutes,row.requiredMinutes);
    for(const slot of slots){
      const op=lookup.get(slot.operatorId),machine=lookup.get(slot.machineId);
      assert.equal(op.site,row.site);assert.equal(machine.site,row.site);
      assert.ok(slot.date<=row.dueDate&&slot.startMinute>=op.startMinute&&slot.endMinute<=op.endMinute);
      assert.ok(op.models.includes(machine.model));
      assert.ok(row.batches.every(b=>machine.materials.includes(b.material)&&machine.length>=b.length&&machine.width>=b.width));
    }
  }
});
test('demo server exposes the fleet snapshot and existing resource and capacity APIs',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-fleet-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo(config,web);
  t.after(demo.close);
  const page=await (await fetch(demo.url+'/fleet.html')).text();
  assert.match(page,/SYNTHETIC DEMO/);assert.match(page,/Only workshops/);
  assert.match(await (await fetch(demo.url)).text(),/href="\/fleet.html"/);
  const get=async path=>(await fetch(demo.url+'/api/workshops/'+path)).json();
  assert.equal((await get('capacity')).workshops.length,10);
  const saved=await get('schedule');
  assert.equal(saved.resources.length,50);
  const booked=saved.reservations.reduce((sum,r)=>sum+r.endMinute-r.startMinute,0);
  assert.equal(booked,demo.manifest.fleet.rows.reduce((sum,j)=>sum+j.requiredMinutes-j.remainingMinutes,0));
});
