import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {maintenanceForecast} from '../shared/maintenance-forecast.mjs';
import {workshopDateOpen} from '../shared/workshop-calendar.mjs';

const config=options(['--scenario','maintenance','--count','50']);
const {manifest:{maintenance:m,fleet},files}=await generateDemo(config);
const schedule=JSON.parse(files.get('workshop-schedule.json'));
const overlap=(a,b)=>a.date===b.date&&a.startMinute<b.endMinute&&b.startMinute<a.endMinute;

test('forecast repeats, counts booked minutes once and leaves fleet data unchanged',async()=>{
  assert.deepEqual((await generateDemo(config)).manifest.maintenance,m);
  assert.deepEqual((await generateDemo({...config,scenario:'fleet'})).files,files);
  assert.equal(m.rows.length,30);
  assert.equal(m.totals.booked,schedule.reservations.reduce((n,r)=>n+r.endMinute-r.startMinute,0));
  for(const r of m.rows){
    assert.ok(r.postRisk>=0&&r.postRisk<=r.risk&&r.risk<=1);
    if(!r.booked)assert.equal(r.risk,0);
    if(!r.visit)assert.equal(r.postRisk,r.risk);
  }
});

test('service proposals respect calendars, technician shifts, bookings and due times',()=>{
  const visits=m.rows.filter(r=>r.visit);
  assert.equal(visits.length,4);
  for(const {visit:v,due} of visits){
    const machine=fleet.fleet.find(x=>x.id===v.machineId);
    assert.ok(workshopDateOpen(v.date,machine.calendar));
    assert.ok(v.startMinute>=420&&v.endMinute<=1200&&v.endMinute-v.startMinute===45);
    assert.ok(v.date<due.date||v.date===due.date&&v.endMinute<=due.startMinute);
    assert.ok(!schedule.reservations.some(r=>r.machineId===v.machineId&&overlap(r,v)));
    assert.ok(!visits.some(({visit:w})=>w!==v&&w.site===v.site&&overlap(w,v)));
  }
  assert.equal(m.rows.filter(r=>r.due&&!r.visit).length,6);
  assert.equal(m.rows.filter(r=>r.visit&&r.postWear>=0.8).length,1);
});

test('expected cost includes service fees and preserves unresolved risk',()=>{
  assert.deepEqual(m.totals,{booked:11788,due:10,visits:4,unresolved:7,beforeCents:241088,
    afterCents:194071,visitCents:18000,netCents:29017});
  for(const r of m.rows)assert.equal(r.afterCents,Math.round(r.postRisk*36000));
  assert.throws(()=>maintenanceForecast({snapshot:fleet,schedule},{}),/counters/);
});

test('one technician can fit only one visit in an exact 45 minute opening',()=>{
  const date='2026-12-23';
  const resources=['a','b','c','d'].map((id,i)=>({id,name:id,site:'test',kind:i<2?'machine':'operator',
    calendar:{workingDays:[3],closedDates:[]}}));
  const reservations=['a','b'].map((machineId,i)=>({id:'s'+i,machineId,operatorId:i?'d':'c',jobId:'j'+i,
    date,startMinute:465,endMinute:525}));
  const start={tool:900,machine:0};
  const report=maintenanceForecast({snapshot:{days:[date],fleet:resources},schedule:{resources,reservations}},{a:start,b:start});
  assert.equal(report.totals.due,2);
  assert.equal(report.totals.visits,1);
  assert.equal(report.rows[0].visit.endMinute,465);
  assert.equal(report.rows[1].visit,null);
});

test('temporary demo links the machine health report',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-maintenance-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo(config,web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/maintenance.html/);
  assert.match(await (await fetch(demo.url+'/maintenance.html')).text(),/Threshold reached again/);
});
