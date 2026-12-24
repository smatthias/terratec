import {test} from 'node:test';
import assert from 'node:assert/strict';
import {effectScope,reactive,ref,nextTick} from 'vue';
import {useOverview} from './overview-refresh.js';

function setup(t){
  const calls=[];
  t.mock.method(globalThis,'fetch',(url,{signal})=>new Promise(resolve=>{
    calls.push({signal,day:new URL(url,'http://local').searchParams.get('day'),reply:data=>resolve(Response.json(data))});
  }));
  t.mock.timers.enable({apis:['setTimeout']});
  const scope=effectScope(),revision=ref(0),props=reactive({day:'2026-12-01',jobs:[]});
  t.after(()=>scope.stop());
  const state=scope.run(()=>useOverview(props,revision));
  const advance=async(ms=120)=>{await nextTick();t.mock.timers.tick(ms);await new Promise(r=>setImmediate(r));};
  return {state,props,revision,calls,scope,advance};
}
test('rapid saves and job changes share one refresh and retain the current snapshot',async t=>{
  const {state,props,revision,calls,advance}=setup(t);
  await advance(0);calls[0].reply({day:props.day,orders:0});await advance(0);
  revision.value++;await advance(60);props.jobs=[];await advance(60);revision.value++;await advance(119);
  assert.equal(calls.length,1);assert.equal(state.report.value.orders,0);assert.ok(state.loading.value);
  await advance(1);assert.equal(calls.length,2);
  calls[1].reply({day:props.day,orders:1});await advance(0);
  assert.equal(state.report.value.orders,1);assert.equal(state.loading.value,false);
});
test('date changes prevent late replies from replacing the visible day and disposal cancels requests',async t=>{
  const {state,props,calls,scope,advance}=setup(t);
  await advance(0);props.day='2026-12-02';await advance();
  assert.ok(calls[0].signal.aborted);
  calls[1].reply({day:props.day});await advance(0);calls[0].reply({day:calls[0].day});await advance(0);
  assert.equal(state.report.value.day,props.day);
  props.day='';await advance();assert.equal(state.report.value,null);assert.match(state.error.value,/date/);
  props.day='2026-12-03';await advance();scope.stop();assert.ok(calls[2].signal.aborted);
});
test('wrong-date refresh shows stale warning until a successful retry',async t=>{
  const {state,props,calls,advance}=setup(t);
  await advance(0);calls[0].reply({day:props.day});await advance(0);
  state.refresh();await advance();calls[1].reply({day:'2026-12-20'});await advance(0);
  assert.match(state.error.value,/previous snapshot/);assert.equal(state.report.value.day,props.day);
  state.refresh();await advance();calls[2].reply({day:props.day});await advance(0);
  assert.equal(state.error.value,'');assert.equal(state.loading.value,false);
});
