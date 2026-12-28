import test from 'node:test';
import assert from 'node:assert/strict';
import {effectScope,reactive} from 'vue';
import {useTeamFeed} from './team-feed.js';

function setup(t){
  const scope=effectScope(),props=reactive({project:'p',pair:{id:'pair'},from:1,to:2,busy:false});
  let tick,cleared=false,visible=true;
  t.mock.method(globalThis,'setInterval',(fn,ms)=>{assert.equal(ms,15000);tick=fn;return 42;});
  t.mock.method(globalThis,'clearInterval',id=>{assert.equal(id,42);cleared=true;});
  const data={cursor:'first',rows:[],activity:[{seq:2}],role:'reviewer'};
  const fetcher=t.mock.method(globalThis,'fetch',async()=>Response.json(data));
  const feed=scope.run(()=>useTeamFeed(props,()=>visible));
  t.after(()=>scope.stop());
  feed.token.value='example';
  return {feed,fetcher,props,scope,data,cleared:()=>cleared,show:v=>visible=v,
    tick:async()=>{tick();await new Promise(r=>setImmediate(r));}};
}
test('visible polling reports incoming changes, retains draft and requires acknowledgement',async t=>{
  const {feed:f,fetcher,tick,data,show,props}=setup(t);
  await f.sync(false);
  f.note.value='draft';f.action.value='Request changes';
  await tick();f.opened.value=true;show(false);await tick();show(true);
  f.auto.value=false;await tick();f.auto.value=true;props.busy=true;await tick();props.busy=false;
  assert.equal(fetcher.mock.callCount(),1);
  data.rows.push({author:'Alex',action:'Comment'});data.activity.unshift({seq:3});data.cursor='next';
  await tick();
  assert.equal(JSON.parse(fetcher.mock.calls[1].arguments[1].body).cursor,'first');
  assert.match(f.notice.value,/Alex.*Comment.*version 3/);
  assert.equal(f.note.value,'draft');
  await f.sync(true);
  assert.equal(fetcher.mock.callCount(),2);
  f.notice.value='';
  await f.sync(true);
  const body=JSON.parse(fetcher.mock.calls[2].arguments[1].body);
  assert.equal(body.expected,1);assert.equal(body.note,'draft');assert.equal(body.action,'Request changes');
  assert.equal(f.note.value,'');
});
test('single in-flight poll, late responses and cleanup on disconnect',async t=>{
  const {feed:f,fetcher,tick,scope,cleared,data}=setup(t);
  await f.sync(false);f.opened.value=true;
  let finish;
  fetcher.mock.mockImplementation(()=>new Promise(r=>finish=r));
  await tick();await tick();
  assert.equal(fetcher.mock.callCount(),2);
  f.token.value='';
  assert.equal(fetcher.mock.calls[1].arguments[1].signal.aborted,true);
  finish(Response.json(data));await tick();
  assert.equal(f.team.value,null);
  scope.stop();assert.ok(cleared());
});
test('conflict preserves draft, unchanged refresh unlocks and revoked credentials clear the feed',async t=>{
  const {feed:f,fetcher}=setup(t);
  await f.sync(false);f.note.value='keep';
  fetcher.mock.mockImplementationOnce(async()=>Response.json({error:'Conflict'},{status:409}));
  await f.sync(true);
  assert.ok(f.conflict.value);assert.equal(f.note.value,'keep');
  fetcher.mock.mockImplementationOnce(async()=>Response.json({unchanged:true}));
  await f.sync(false);
  assert.equal(f.conflict.value,false);assert.equal(f.team.value.cursor,'first');
  fetcher.mock.mockImplementationOnce(async()=>Response.json({error:'Denied'},{status:403}));
  await f.sync(false);
  assert.equal(f.team.value,null);
});
