import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetRecipe,generateCabinet} from './cabinet-generator.mjs';
import {sheetReview,contour} from './front-workshop.mjs';
import {passPlan,productionPlan,toolLibrary,writeTools,libraryKey} from './cabinet-run.mjs';
const tool={name:'Trial',diameter:6,step:5,feed:1000};
const offcut={id:'A',material:'birch',thickness:.018,width:1650,height:1200,grain:false};
function fixture(kind){
  const r=cabinetRecipe();
  if(kind)Object.assign(r.bays[0],{corner:{kind,size:15},hinge:80});
  const p=generateCabinet(r),stock=sheetReview(p,r,6,true);
  return {r,p,stock,run:(items=[],t=tool)=>productionPlan(p,r,stock,t,items)};
}
test('preset library validates limits, round-trips edits and detects concurrent writes',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const raw=writeTools(storage,null,[tool]);
  assert.deepEqual(toolLibrary(raw),[tool]);
  assert.throws(()=>writeTools(storage,null,[]),/changed/);
  assert.throws(()=>writeTools(storage,raw,[tool,{...tool,name:' trial '}]),/distinct/);
  for(const entry of [{feed:0},{diameter:11},{step:0},{name:''},{feed:NaN}])
    assert.throws(()=>writeTools(storage,raw,[{...tool,...entry}]));
  assert.equal(data.get(libraryKey),raw);
  const updated=writeTools(storage,raw,[{...tool,name:'Updated'}]);
  assert.equal(toolLibrary(updated)[0].name,'Updated');
  assert.equal(writeTools(storage,updated,[]),'[]');
});

test('depth schedule stops exactly at thickness and time scales with feed',()=>{
  const p={length:500,width:300,thickness:18},result=passPlan(p,null,tool);
  assert.deepEqual(result.depths,[5,10,15,18]);
  assert.equal(result.mm,1600+6*Math.PI);
  assert.equal(result.minutes,4*result.mm/1000);
  assert.equal(passPlan(p,null,{...tool,feed:2000}).minutes,result.minutes/2);
  assert.deepEqual(passPlan(p,null,{...tool,step:20}).depths,[18]);
  assert.deepEqual(passPlan(p,null,{...tool,step:6}).depths,[6,12,18]);
});

for(const kind of ['fillet','chamfer'])test(kind+' pass lengths agree with the simulated path and drilling precedes profiles',()=>{
  const {p,run}=fixture(kind);
  const result=run(),steps=result.sequence.filter(s=>s.stage==='Profile');
  assert.equal(new Set(steps.map(s=>s.id)).size,p.panels.length);
  assert.equal(steps.length,p.panels.length);
  assert.equal(result.minutes,steps.reduce((n,s)=>n+s.minutes,0));
  const profile=p.profiles[0],part=p.panels.find(q=>q.id===profile.panel);
  const distance=contour(part,profile,3).reduce((n,s)=>n+s.length,0);
  assert.ok(Math.abs(distance-steps.find(s=>s.id===part.id).mm)<1e-7);
  const started=new Set();
  let holes=0;
  for(const s of result.sequence){
    if(s.stage==='Profile')started.add(s.source);
    else{
      assert.ok(!started.has(s.source));
      holes+=s.drills.reduce((n,d)=>n+d.count,0);
    }
  }
  assert.equal(holes,p.holes);
  assert.equal(p.design,null);
});

test('optimisation isolates reuse savings and leaves original stock and quote intact',()=>{
  const {p,run,stock}=fixture();
  const original=structuredClone({p,stock,offcut});
  const result=run([offcut]);
  assert.equal(result.freshCost,19500);
  assert.equal(result.cost,13000);
  assert.deepEqual(result.offcuts,['A']);
  for(const patch of [{material:'oak'},{thickness:.02},{width:1}]){
    const ignored=run([{...offcut,...patch}]);
    assert.deepEqual(ignored.offcuts,[]);
    assert.equal(ignored.freshCost,ignored.cost);
  }
  assert.deepEqual({p,stock,offcut},original);
  assert.throws(()=>run([],{...tool,diameter:5}),/clearance/);
});

test('incomplete stock suppresses totals and sequence',()=>{
  const {p,r}=fixture();
  const stock=sheetReview(p,{...r,stockWidthMm:110},6,false);
  const result=productionPlan(p,r,stock,tool,[]);
  assert.equal(result.blocked,true);
  assert.ok(result.missing.length);
  assert.equal(result.cost,undefined);
  assert.equal(result.sequence,undefined);
});
