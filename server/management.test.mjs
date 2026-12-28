import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {managementReport} from './management.mjs';
import {makeServer} from './index.mjs';
import {validateProject} from '../shared/project.mjs';

const day='2026-12-23';
function job(id,state='assigned',dueDate=day,workshop='Shop'){
  const manifest={summary:{sheets:3},validation:{status:state==='blocked'?'blocked':'ok',issues:[]}};
  const revision={number:1,manifest,status:['blocked','planned'].includes(state)?'planned':'reviewed',
    quotes:[{lifecycle:{status:'sent'}}]};
  if(['assigned','completed','cancelled','in-production'].includes(state))revision.fulfilment={status:state,workshop,dueDate};
  return {id,name:id,revisions:[revision]};
}
test('latest open approvals, blocked work and deadlines exclude closed jobs and restored copies',()=>{
  const past='2026-12-22';
  const jobs=[job('a','planned'),job('b','blocked'),job('c','completed',past),job('d','assigned',past),
    job('e','cancelled',past),{...job('f','assigned',past),restoredFrom:{id:'d'}}];
  jobs[0].revisions.unshift({quotes:[{lifecycle:{status:'sent'}}]});
  const result=managementReport(jobs,day,[],[]);
  assert.equal(result.excluded,1);assert.equal(result.overdue,1);assert.equal(result.reviews,1);
  assert.equal(result.sent,3);assert.equal(result.attention,3);
  assert.equal(result.loads[0].sheets,3);
  assert.ok(result.rows.find(r=>r.id==='b').issues.some(i=>i.includes('Blocked')));
});
test('loads combine workshop names and distinguish overbooked, closed, unknown and undated days',()=>{
  const settings=[{name:'Shop',sheetsPerDay:4,calendar:{workingDays:[3],closedDates:[]}}];
  const jobs=[job('a'),job('b','in-production',day,'SHOP'),job('c','assigned','2026-12-24'),
    job('d','assigned',day,'Other'),job('e','assigned','')];
  const {loads,rows}=managementReport(jobs,day,settings,[]);
  assert.equal(loads[0].utilization,150);assert.equal(loads[0].overbooked,true);
  assert.equal(loads.find(d=>d.date==='2026-12-24').limit,0);
  assert.equal(loads.find(d=>!d.date).limit,null);
  assert.ok(rows.find(r=>r.id==='c').issues.includes('Workshop closed'));
  assert.ok(rows.find(r=>r.id==='d').issues.includes('Set capacity'));
  assert.ok(rows.find(r=>r.id==='e').issues.includes('Set due date'));
});
test('profit keeps currencies separate and reports partial actual cost coverage without leaking order details',()=>{
  const quote={jobId:'a',jobName:'a',currency:'EUR',status:'accepted',costCents:600,customer:'Private',
    order:{net:1000,tax:190,total:1190,paid:500,profit:400}};
  const values={materials:500,hardware:0,other:0,labourMinutes:0,labourRate:0,machineMinutes:0,machineRate:0,targetBps:0};
  const priced={...quote,order:{...quote.order,costHistory:[{values}]}};
  const result=managementReport([job('a')],day,[],[quote,priced,{...quote,currency:'USD'},{...priced,restored:true}]);
  const [eur,usd]=result.finance;
  assert.equal(eur.net,2000);assert.equal(eur.balance,1380);assert.equal(eur.recorded,1);
  assert.equal(eur.actualProfit,500);assert.equal(eur.estimatedProfit,800);
  assert.equal(usd.actualProfit,null);assert.equal(result.rows[0].profits[0].actualProfit,null);
  assert.doesNotMatch(JSON.stringify(result),/Private|costHistory/);
});
test('management API validates dates, remains read only and reports unavailable sources separately',async t=>{
  const dataDir=await mkdtemp(join(tmpdir(),'tt-management-'));
  const server=makeServer({dataDir});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{await new Promise(r=>server.close(r));await rm(dataDir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  const url=base+'management?day='+day;
  assert.equal((await fetch(base+'management?day=2026-02-30')).status,400);
  assert.equal((await fetch(url,{method:'POST'})).status,405);
  const empty=await (await fetch(url)).json();
  assert.deepEqual(empty.finance,[]);assert.deepEqual(empty.loads,[]);
  const roomProject=validateProject({schemaVersion:1,units:'m',name:'Source',room:{width:6,depth:4,height:3}});
  const project=validateProject({...roomProject,room:{...roomProject.room,furniture:[{id:'a',name:'Cabinet',type:'cabinet',width:.9,height:1.2,depth:.5,thickness:.018,shelves:1,x:0,z:0,rotation:0}]}});
  const result=await fetch(base+'jobs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'Kitchen',project})});
  assert.equal(result.status,201);
  for(const name of ['sales-orders.json','workshop-capacity.json'])await writeFile(join(dataDir,name),'{');
  const snapshot=await (await fetch(url)).json();
  assert.equal(snapshot.reviews,1);assert.equal(snapshot.rows[0].name,'Kitchen');
  assert.equal(snapshot.finance,null);assert.equal(snapshot.loads,null);
  assert.equal(await readFile(join(dataDir,'sales-orders.json'),'utf8'),'{');
});
