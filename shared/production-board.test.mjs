import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createJobManifest} from './job-manifest.mjs';
import {jobSummary} from './job-register.mjs';
import {quoteCosting} from './quote.mjs';
import {productionBoard,productionParts,quoteBreakdown,inspectionKey,readInspections,saveInspection,productionSheet} from './production-board.mjs';

const project=JSON.parse(await readFile(new URL('../fixtures/acceptance/local-workshop-v1.json',import.meta.url)));
const manifest=await createJobManifest(project);
const revision={number:1,manifest,status:'reviewed',fulfilment:{workshop:'North',status:'assigned',dueDate:'2026-12-07'}};
const job=jobSummary({id:'job1',name:'Studio',revisions:[revision]});
const parts=productionParts(manifest);
const event={index:0,actor:'Operator',outcome:'rejected',note:'Edge chip',at:'2026-12-07T08:30:00Z'};

test('deadline and schedule totals use the selected date and exclude closed work from alerts',()=>{
  const jobs=[job,...['completed','cancelled','in-production','blocked'].map(state=>({...job,
    id:state,workflowState:state,dueDate:state==='blocked'?'':'2026-12-06'}))];
  const before=structuredClone(jobs);
  const slot={jobId:job.id,date:job.dueDate,startMinute:480,endMinute:510};
  const b=productionBoard(jobs,job.dueDate,[slot,{...slot,startMinute:510,endMinute:525},
    {...slot,date:'2027-01-01'},{...slot,jobId:'missing'}]);
  assert.equal(b.active,2);
  assert.equal(b.sheets,6);
  assert.equal(b.overdue,1);
  assert.equal(b.due,1);
  assert.equal(b.reserved,45);
  assert.equal(b.lanes.flatMap(l=>l.jobs).length,5);
  assert.equal(productionBoard(jobs,job.dueDate).reserved,null);
  assert.equal(productionBoard(jobs,job.dueDate,[]).reserved,0);
  assert.deepEqual(jobs,before);
});

test('component list preserves nested panel sizes, oversize blanks and profile cuts',()=>{
  assert.equal(parts.length,manifest.summary.panels);
  assert.equal(parts.length,6);
  assert.match(parts[0].size,/584 × 684 mm/);
  const extra=productionParts({batches:[{materialLabel:'Oak',thickness:.018,
    layout:{sheets:[],unplaced:[{cabinetName:'A',part:'Back',length:3200,width:400}]}}],
    profiles:[{label:'Tube',pieces:[{itemName:'B',part:'Leg',lengthMm:840}]}]});
  assert.equal(extra[0].placed,false);
  assert.equal(extra[1].size,'840 mm');
  assert.throws(()=>readInspections(JSON.stringify([event]),extra),/Invalid inspection/);
});

test('saved pricing is bound to the manifest source and revision',()=>{
  const costing=quoteCosting(manifest,1,{currency:'EUR',sheetRates:{oak:1000,birch:1000,white:1000},
    handleUnitCents:100,labourHourlyCents:1200,labourMinutesPerPanel:10,markupBps:1000});
  const priced={...revision,quotes:[{costing,lifecycle:{status:'sent'}}]};
  const rows=Object.fromEntries(quoteBreakdown(priced));
  assert.equal(rows['Latest quote'],'sent');
  assert.equal(rows['Total before tax'],'€46.20');
  assert.deepEqual(quoteBreakdown({...priced,number:2}),[]);
  assert.deepEqual(quoteBreakdown({...priced,manifest:{...manifest,sourceSha256:'changed'}}),[]);
});

test('reinspection preserves rejection history, survives reload and refuses stale writes',()=>{
  const key=inspectionKey(job.id,revision);
  for(const other of [inspectionKey('other',revision),inspectionKey(job.id,{...revision,number:2}),
    inspectionKey(job.id,{...revision,manifest:{...manifest,manifestSha256:'changed'}})])assert.notEqual(key,other);
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const raw=saveInspection(storage,key,null,parts,event);
  assert.equal(readInspections(raw,parts).rejected,1);
  assert.throws(()=>saveInspection(storage,key,null,parts,event),/changed/);
  assert.throws(()=>saveInspection(storage,key,raw,parts,{...event,note:' '}),/reason/);
  saveInspection(storage,key,raw,parts,{...event,outcome:'passed',note:'Replaced'});
  const restored=readInspections(storage.getItem(key),parts);
  assert.deepEqual([restored.events.length,restored.rejected,restored.passed],[2,0,1]);
  assert.throws(()=>readInspections('invalid',parts));
  assert.throws(()=>readInspections('[{}]',parts));
});

test('printable job sheet escapes notes and identifiers and retains traceability',()=>{
  const history=readInspections(JSON.stringify([{...event,note:'<script>bad()</script>'}]),parts);
  const html=productionSheet('<img src=x>',revision,history);
  assert.ok(html.includes(manifest.manifestSha256));
  assert.doesNotMatch(html,/<script>|<img/);
  assert.match(html,/&lt;script&gt;/);
  assert.match(html,/rejected/);
  assert.match(html,/No matching quote/);
});
