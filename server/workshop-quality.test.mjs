import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeServer} from './index.mjs';
import {jobStore} from './job-store.mjs';
import {productionParts} from '../shared/production-board.mjs';
import {qualityState,qualityReport,qualityCsv,checks} from '../shared/workshop-quality.mjs';
import {exportJobBackup,validateJobBackup} from '../shared/job-backup.mjs';
const project=JSON.parse(await readFile(new URL('../fixtures/acceptance/local-workshop-v1.json',import.meta.url)));
const base={revision:1,expectedRevision:1};
const reject={index:0,actor:'Alex',note:'Edge chip',lot:'A17',action:'reject',checked:['Dimensions'],
  owner:'Mika',severity:'Critical',category:'Surface and finish'};
const pass={...reject,action:'pass',checked:checks,owner:'',severity:'',category:'',note:'Verified'};
const repair={...pass,action:'repair',checked:[],actor:'Mika',note:'Replacement',lot:'B12'};
async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'quality-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=jobStore(dir),job=await store.create({name:'Quality',project});
  const {id}=job,rev=job.revisions[0],parts=productionParts(rev.manifest);
  await store.review(id,{...base,reviewer:'J',note:'Reviewed'});
  const request=(expectedCount,entry)=>({...base,expectedCount,manifestSha256:rev.manifest.manifestSha256,...entry});
  const save=(n,e)=>store.quality(id,request(n,e));
  const track=(status,expectedEvent)=>store.fulfil(id,{...base,actor:'Alex',workshop:'North',note:'Progress',status,expectedEvent});
  return {dir,store,id,parts,request,save,track};
}

test('rework needs a repair and a complete check of the replacement lot',async t=>{
  const {parts,save}=await fixture(t);
  const state=r=>qualityState(r.revisions[0],parts);
  const rejected=state(await save(0,reject));
  assert.equal(rejected.critical,1);
  await assert.rejects(save(1,pass),/rework/);
  const fixed=state(await save(1,repair));
  assert.equal(fixed.components[0].status,'Reinspect');
  assert.equal(fixed.open,1);
  await assert.rejects(save(2,pass),/lot/);
  const done=state(await save(2,{...pass,lot:'B12'}));
  assert.equal(done.open,0);assert.equal(done.passed,1);assert.equal(done.defects,1);
  assert.deepEqual(done.lots,[{lot:'A17',parts:[1]},{lot:'B12',parts:[1]}]);
});
test('started checklist prevents completion until every part passes and closed jobs are immutable',async t=>{
  const {parts,save,track}=await fixture(t);
  await track('assigned',0);await track('in-production',1);
  await save(0,pass);
  await assert.rejects(track('completed',2),/incomplete/);
  for(let i=1;i<parts.length;i++)await save(i,{...pass,index:i});
  const job=await track('completed',2);
  assert.equal(qualityState(job.revisions[0],parts).complete,true);
  await assert.rejects(save(parts.length,reject),/open reviewed/);
  await validateJobBackup(JSON.parse(await exportJobBackup(job)));
});
test('original workflow without a checklist remains available',async t=>{
  const {track}=await fixture(t);
  await track('assigned',0);await track('in-production',1);
  assert.equal((await track('completed',2)).revisions[0].fulfilment.status,'completed');
});
test('invalid classifications, missing checks, stale writes and wrong manifests leave the job intact',async t=>{
  const {id,store,save}=await fixture(t);
  for(const patch of [{owner:''},{category:'Other'},{severity:'Unknown'},{lot:''},{actor:' '},{index:-1},
    {manifestSha256:'wrong'},{checked:['Surface and finish']},{checked:['Dimensions','Dimensions']}])
    await assert.rejects(save(0,{...reject,...patch}));
  await assert.rejects(save(0,{...pass,checked:[]}));
  await assert.rejects(save(0,repair));
  assert.equal((await store.read(id)).revisions[0].quality,undefined);
  const results=await Promise.allSettled([save(0,pass),save(0,reject)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
});
test('backups replay quality transitions, preserve replacement history and reject invalid rehashed events',async t=>{
  const {dir,id,store,parts,save}=await fixture(t);
  await save(0,{...reject,note:'=SUM(1,2)'});
  const original=await save(1,repair);
  const reopened=await jobStore(dir).read(id);
  const restored=await store.restore(JSON.parse(await exportJobBackup(reopened)));
  assert.notEqual(restored.id,id);
  const report=qualityReport(restored,restored.revisions[0],parts);
  assert.deepEqual(report.events,original.revisions[0].quality);
  assert.equal(report.open,1);
  assert.ok(qualityCsv(report).includes('"\'=SUM(1,2)"'));
  original.revisions[0].quality[0].severity='Invalid';
  await assert.rejects(validateJobBackup(JSON.parse(await exportJobBackup(original))),/severity/);
});
test('HTTP quality actions require current revision and reject conflicting saves',async t=>{
  const {dir,id,request}=await fixture(t);
  const server=makeServer({dataDir:dir});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const url='http://127.0.0.1:'+server.address().port+'/api/jobs/'+id+'/quality';
    const post=body=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal((await post(request(0,{...reject,revision:2}))).status,409);
    assert.equal((await post(request(0,reject))).status,200);
    assert.equal((await post(request(0,pass))).status,409);
    assert.equal((await post(request(1,pass))).status,400);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
