import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packPanels} from './nesting.mjs';
import {optimizeCuts,stockKey,storeInventory} from './cutting-optimizer.mjs';
import {forecast,defaults,compareProduction,remnants,reconcile} from './production-forecast.mjs';

function batch(dims,settings={}){
  const parts=dims.map(([length,width],i)=>({id:String(i),length,width}));
  return {number:1,material:'oak',materialLabel:'Oak',thickness:.018,panelCount:parts.length,
    layout:packPanels(parts,{stockLengthMm:1000,stockWidthMm:1000,...settings})};
}
const variants=(b,options={})=>compareProduction(rank=>optimizeCuts([b],{...options,rank}),defaults);
const offcut={id:'O1',width:600,height:400,material:'oak',thickness:.018,grain:true};

test('a half sheet requires one split and one load with separate material and time costs',()=>{
  const b=batch([[1000,500]],{stockKerfMm:0});
  const p=optimizeCuts([b],{prices:{[stockKey(b)]:4200}});
  const m=forecast(p,{...defaults,speed:2,seconds:30,hourly:60});
  assert.deepEqual(m,{minutes:8,loads:1,cuts:1,mm:1000,scrap:0,usable:500000,material:4200,labour:800,total:5000});
  assert.equal(forecast(optimizeCuts([b]),defaults).total,null);
  assert.equal(forecast(optimizeCuts([batch([[1000,1000]])]),defaults).cuts,0);
});
test('scrap and time alternatives improve different metrics on the same six blanks',()=>{
  const b=batch([[552,272],[611,395],[670,518],[729,641],[108,174],[167,297]]);
  const original=structuredClone(b);
  const rows=variants(b),[base,scrap,time]=rows.map(r=>r.estimate);
  assert.ok(scrap.scrap<base.scrap&&scrap.scrap<time.scrap);
  assert.ok(time.minutes<base.minutes&&time.minutes<scrap.minutes);
  for(const {plan,estimate} of rows){
    const r=plan.results[0];
    assert.equal(r.unused,estimate.scrap+estimate.usable);
    assert.deepEqual(r.sheets.flatMap(s=>s.panels.map(p=>p.id)).sort(),['0','1','2','3','4','5']);
  }
  assert.deepEqual(original,b);
  assert.deepEqual(variants(b),rows);
});
test('grain locks block forced rotation and incomplete plans have no estimate or stock return',()=>{
  const b=batch([[400,600]],{stockWidthMm:500,stockAllowRotation:false});
  for(const {plan,estimate} of variants(b,{offcuts:[offcut]})){
    assert.equal(estimate,null);
    assert.throws(()=>forecast(plan,defaults),/unplaced/);
    assert.throws(()=>remnants(plan,100),/incomplete/);
  }
  const flex=batch([[400,600]],{stockWidthMm:500});
  for(const {plan} of variants(flex,{offcuts:[offcut]}))assert.deepEqual(plan.usedOffcuts,[]);
});
test('measured returns preserve material and grain and remove only used stock',()=>{
  const items=[offcut,{...offcut,id:'B',material:'birch'}];
  const p=optimizeCuts([batch([[300,400]],{stockKerfMm:3})],{offcuts:items});
  assert.equal(forecast(p,defaults).material,0);
  const [piece]=remnants(p,150);
  assert.equal(piece.width,297);
  assert.equal(piece.x,303);
  const entry={key:piece.key,width:295,height:396,id:'O2'};
  const updated=reconcile(items,p,150,[entry],true);
  assert.deepEqual(updated,[items[1],{...offcut,width:295,height:396,id:'O2'}]);
  assert.throws(()=>reconcile(items,p,150,[entry],false),/Confirm/);
  assert.throws(()=>reconcile(items,p,150,[entry,entry],true),/repeated/);
  assert.throws(()=>reconcile(updated,p,150,[],true),/Reload/);
  for(const override of [{id:'o1'},{id:'b'},{width:298},{height:0},{key:'unknown'}])
    assert.throws(()=>reconcile(items,p,150,[{...entry,...override}],true));
  let raw=JSON.stringify(items);
  const storage={getItem:()=>raw,setItem:(_,v)=>{raw=v;}};
  const snapshot=raw;
  storeInventory(storage,snapshot,updated);
  assert.throws(()=>storeInventory(storage,snapshot,items),/Reload/);
  assert.deepEqual(JSON.parse(raw),updated);
});
test('trim, kerf and undersized remainders stay in waste and impossible shop rates fail',()=>{
  const p=optimizeCuts([batch([[900,900]],{stockTrimMm:10})]);
  assert.equal(forecast(p,defaults).scrap,190000);
  assert.equal(forecast(p,{...defaults,minimum:50}).usable,77*(980+900));
  for(const bad of [{speed:0},{seconds:-1},{hourly:NaN},{handling:''},{minimum:0},{setup:Infinity}])
    assert.throws(()=>forecast(p,{...defaults,...bad}),/Check/);
});
