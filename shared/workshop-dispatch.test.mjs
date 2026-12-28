import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {demand,dispatch} from './workshop-dispatch.mjs';
import {createJobManifest} from './job-manifest.mjs';
import {jobSummary} from './job-register.mjs';

const date='2026-12-07',tomorrow='2026-12-08';
const calendar={workingDays:[1,2,3,4,5],closedDates:[]};
const resource=(id,kind)=>({id,name:id,kind,calendar});
const schedule={revision:3,resources:[resource('router','machine'),resource('saw','machine'),
  resource('alex','operator'),resource('sam','operator')],reservations:[]};
const request=(jobId,requiredMinutes=60,machineId='router',operatorId='alex')=>({jobId,requiredMinutes,machineId,operatorId});
const detail=(id,options={})=>({id,name:id,priority:0,after:[],workflowState:'assigned',sheets:[],transit:0,dueDate:date,...options});
const window=(date,startMinute=480,endMinute=540)=>({date,startMinute,endMinute});
const input={windows:[window(date),window(tomorrow)],jobs:[request('A'),request('B')]};
const slot={id:'booked',jobId:'X',date,machineId:'router',operatorId:'alex',startMinute:450,endMinute:500};
test('earlier deadline wins an equal priority tie and explicit priority can override it',()=>{
  const jobs=[detail('A',{dueDate:tomorrow}),detail('B')];
  const before=structuredClone([schedule,input,jobs]);
  const {priority,queue}=dispatch(schedule,input,jobs,{});
  assert.equal(queue.late,1);
  assert.equal(priority.late,0);
  assert.deepEqual(priority.rows.map(j=>j.jobId),['B','A']);
  assert.deepEqual([schedule,input,jobs],before);
  jobs[0].priority=9;
  assert.equal(dispatch(schedule,input,jobs,{}).priority.rows[0].jobId,'A');
});
test('dependencies cross independent machines and wait for saved work before delivery',()=>{
  const source={...schedule,reservations:[{...slot,jobId:'A',startMinute:520,endMinute:535}]};
  const plan=dispatch(source,{...input,jobs:[request('B',15,'saw','sam'),request('A',20)]},
    [detail('A'),detail('B',{after:['A'],priority:9,transit:1})],{}).priority;
  const [a,b]=plan.rows;
  assert.equal(a.finish.endMinute,535);
  assert.deepEqual(b.segments.map(s=>[s.date,s.startMinute,s.endMinute]),[[date,535,540],[tomorrow,480,490]]);
  assert.equal(b.delivery,'2026-12-09');
  assert.equal(b.status,'Late');
});
test('shortage holds dependent jobs and no partial material is deducted',()=>{
  const sheet={key:'oak',label:'Oak',count:2};
  const plan=dispatch(schedule,input,[detail('A',{sheets:[sheet,{...sheet,key:'pine'}]}),detail('B',{after:['A']})],{oak:2,pine:1}).queue;
  assert.equal(plan.rows[0].shortages[0].missing,1);
  assert.equal(plan.remaining.oak,2);
  assert.equal(plan.rows[1].status,'Waiting for prerequisite');
  assert.equal(plan.incomplete,2);
});
test('partial work holds sheets once and clips booked minutes at window boundaries',()=>{
  const sheets=[{key:'oak',label:'Oak',count:1}];
  const plan=dispatch({...schedule,reservations:[slot]},{...input,windows:[window(date)]},
    [detail('A',{sheets}),detail('B',{sheets})],{oak:1}).queue;
  assert.deepEqual(plan.load.map(r=>[r.reserved,r.planned,r.free]),[[20,40,0],[20,40,0]]);
  assert.equal(plan.rows[0].remainingMinutes,20);
  assert.match(plan.rows[0].bottleneck,/router full/);
  assert.equal(plan.rows[1].status,'Sheet shortage');
  assert.equal(plan.rows[0].delivery,null);
});
test('closed machines, invalid quantities and dependency cycles are explicit',()=>{
  const s=structuredClone(schedule);
  s.resources[0].calendar.closedDates=[date,tomorrow];
  const jobs=[detail('A'),detail('B')];
  assert.match(dispatch(s,input,jobs,{}).queue.rows[0].bottleneck,/router closed/);
  for(const options of [{priority:10},{after:['missing']},{transit:-1},{sheets:[{key:'missing',count:1}]}])
    assert.throws(()=>dispatch(schedule,input,[detail('A',options),jobs[1]],{}));
  assert.throws(()=>dispatch(schedule,input,[detail('A',{after:['B']}),detail('B',{after:['A']})],{}),/Circular/);
});
test('manifest quantities remain separate across workshops and stale records are rejected',async()=>{
  const project=JSON.parse(await readFile(new URL('../fixtures/acceptance/local-workshop-v1.json',import.meta.url)));
  const manifest=await createJobManifest(project);
  const record={id:'A',name:'Cabinet',updatedAt:'v1',revisions:[{number:1,manifest,status:'reviewed',
    fulfilment:{workshop:'North',status:'assigned',dueDate:date}}]};
  const job=jobSummary(record),a=demand(job,record);
  assert.equal(a.sheets.reduce((n,s)=>n+s.count,0),manifest.summary.sheets);
  assert.ok(a.sheets.length);
  assert.throws(()=>demand(job,{...record,updatedAt:'v2'}),/changed/);
  record.revisions[0].fulfilment.workshop='South';
  const b=demand(jobSummary(record),record);
  assert.notEqual(a.sheets[0].key,b.sheets[0].key);
});
