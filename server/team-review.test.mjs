import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash,randomBytes} from 'node:crypto';
import {makeServer} from './index.mjs';
import {projectStore} from './project-store.mjs';
import {createTimeline,appendVersion} from '../shared/timeline.mjs';
import {reviewPair} from '../shared/revision-review.mjs';
import {validateProject} from '../shared/project.mjs';

async function setup(t){
  const dataDir=await mkdtemp(join(tmpdir(),'team-review-')),projects=projectStore(dataDir);
  const a=validateProject({schemaVersion:1,units:'m',name:'First',room:{width:6,depth:4,height:3}});
  const b={...a,name:'Second'},timeline=appendVersion(createTimeline(a,{at:0}),a,b,{at:5000});
  const project=(await projects.save(b)).id;
  await projects.saveTimeline(project,timeline);
  const {id}=await reviewPair(timeline,1,2);
  const keys={},members=['viewer','commenter','reviewer'].map(role=>{
    keys[role]=randomBytes(32).toString('hex');
    return {project,role,author:role+' user',sha256:createHash('sha256').update(keys[role]).digest('hex')};
  });
  let server;
  async function restart(reviewers=JSON.stringify(members)){
    if(server?.listening)await new Promise(r=>server.close(r));
    server=makeServer({dataDir,reviewers});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
  }
  t.after(async()=>{
    if(server?.listening)await new Promise(r=>server.close(r));
    await rm(dataDir,{recursive:true,force:true});
  });
  await restart();
  const send=(role,fields={},target=project)=>fetch('http://127.0.0.1:'+server.address().port+'/api/projects/'+target+'/reviews',{
    method:'POST',headers:{Authorization:'Bearer '+keys[role],'Content-Type':'application/json'},
    body:JSON.stringify({from:1,to:2,id,action:'Read',expected:0,key:'',note:'',...fields})
  });
  return {send,restart,members,projects,project,timeline,b};
}
test('team access is disabled by default, project bound and role checked',async t=>{
  const {send,restart,members}=await setup(t);
  assert.equal((await send('unknown')).status,403);
  assert.equal((await send('viewer',{},'another')).status,403);
  assert.equal((await send('viewer',{action:'Comment',note:'No'})).status,403);
  assert.equal((await send('commenter',{action:'Approve'})).status,403);
  assert.throws(()=>makeServer({reviewers:JSON.stringify([...members,members[0]])}),/Invalid TERRATEC/);
  await restart('');
  assert.equal((await send('reviewer')).status,503);
});
test('shared feedback survives restart with server identity, target and decision checks',async t=>{
  const {send,restart}=await setup(t);
  assert.equal((await send('reviewer',{id:'stale'})).status,409);
  assert.equal((await send('reviewer',{to:3})).status,409);
  assert.equal((await send('commenter',{action:'Comment',note:'?',key:'unknown'})).status,400);
  assert.equal((await send('commenter',{action:'Comment',note:'New name?',key:'project',author:'fake'})).status,200);
  assert.equal((await send('reviewer',{action:'Request changes',note:'Rename',expected:1})).status,200);
  await restart();
  const {status,rows}=await (await send('viewer')).json();
  assert.equal(status,'Changes requested');
  assert.equal(rows[0].author,'commenter user');
  assert.equal(rows[0].key,'project');
  assert.equal((await (await send('reviewer',{action:'Approve',expected:2})).json()).status,'Approved by team reviewer');
});
test('concurrent submissions cannot silently overwrite one another',async t=>{
  const {send}=await setup(t);
  const replies=await Promise.all(['One','Two'].map(note=>send('reviewer',{action:'Comment',note})));
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
  assert.equal((await (await send('viewer')).json()).rows.length,1);
  assert.equal((await send('reviewer',{note:'x'.repeat(9000)})).status,413);
});
test('poll cursor detects feedback, role and saved activity changes without sending design data',async t=>{
  const {send,project,projects,timeline,b}=await setup(t);
  const read=async(cursor,role='viewer')=>(await send(role,{cursor})).json();
  const first=await read();
  assert.deepEqual(first.activity.map(v=>v.seq),[2,1]);
  assert.deepEqual(await read(first.cursor),{unchanged:true,cursor:first.cursor});
  assert.equal((await read(first.cursor,'commenter')).role,'commenter');
  await send('reviewer',{action:'Comment',note:'Review this'});
  const next=await read(first.cursor);
  assert.notEqual(next.cursor,first.cursor);
  assert.equal(next.rows[0].note,'Review this');
  let state=b,history=timeline;
  for(let i=1;i<=25;i++){
    const after={...state,name:'New '+i};
    history=appendVersion(history,state,after,{at:5000+i*5000});
    state=after;
  }
  await projects.saveTimeline(project,history);
  const latest=await read(next.cursor);
  assert.equal(latest.activity.length,20);
  assert.equal(latest.activity[0].seq,27);
  assert.deepEqual(Object.keys(latest.activity[0]).sort(),['at','count','label','seq']);
  assert.deepEqual(latest.rows,next.rows);
  assert.equal((await send('unknown',{cursor:latest.cursor})).status,403);
  assert.equal((await send('viewer',{id:'wrong',cursor:latest.cursor})).status,409);
});
