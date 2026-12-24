import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinetRecipe,generateCabinet} from './cabinet-generator.mjs';
import {requirements,forecast,bookKey,readBook,saveBook,euros,draftOrders} from './procurement.mjs';
const a={sku:'A',need:4},b={sku:'B',need:1};
const offer=(sku,cents,pack=1,days=3)=>({sku,cents,pack,days});
const supplier=(name,delivery,...offers)=>({name,delivery,offers});
const book=(...suppliers)=>readBook(JSON.stringify({...readBook(null),suppliers}));
const move=delta=>({sku:'A',delta,reference:'Count',at:'2026-12-22T11:00:00Z'});

test('cabinet demand uses planned new sheets, linear millimetres and distinct drawer depths',()=>{
  const r=cabinetRecipe(),p=generateCabinet(r),items=requirements(r,p,{purchased:2});
  assert.equal(items.find(i=>i.key==='sheet').need,2);
  assert.equal(items.find(i=>i.key==='edge').need,6936);
  assert.equal(items.find(i=>i.key==='pin').need,8);
  assert.throws(()=>requirements(r,p,{blocked:true,purchased:1}));
  r.bays[0]={kind:'drawers',count:2,weight:1,run:300};
  const slides=requirements(r,generateCabinet(r),{purchased:3}).filter(i=>i.key==='slide');
  assert.deepEqual(slides.map(i=>i.need),[2,3]);
  assert.notEqual(slides[0].sku,slides[1].sku);
});
test('delivery is charged once and consolidation beats the cheapest individual lines',()=>{
  const result=forecast([a,b],book(supplier('A',500,offer('A',100),offer('B',250)),supplier('B',500,offer('B',100))));
  assert.equal(result.total,1150);
  assert.equal(result.orders.length,1);
  assert.equal(result.orders[0].lines.length,2);
  const split=forecast([a,b],book(supplier('A',500,offer('A',100),offer('B',250)),supplier('B',50,offer('B',100))));
  assert.equal(split.total,1050);
  assert.equal(split.orders.length,2);
});
test('reserve after consumption and pack rounding differ from immediate shortages',()=>{
  const data=book(supplier('P',150,offer('A',500,4)));
  data.moves=[move(7),move(-2)];data.minimums=[{sku:'A',qty:3}];
  const before=structuredClone(data),r=forecast([a],data);
  assert.deepEqual([r.rows[0].have,r.rows[0].shortage,r.rows[0].buy],[5,0,2]);
  assert.equal(r.orders[0].lines[0].quantity,4);
  assert.equal(r.total,650);
  assert.deepEqual(data,before);
  data.minimums=[];
  assert.equal(forecast([a],data).total,0);
});
test('missing quotes withhold drafts and a same-cost tie favours shorter lead time',()=>{
  const data=book(supplier('Slow',0,offer('A',100,1,7)),supplier('Fast',0,offer('A',100)));
  const incomplete=forecast([a,b],data);
  assert.equal(incomplete.total,null);
  assert.deepEqual(incomplete.missing,['B']);
  assert.throws(()=>draftOrders(incomplete,'Job'));
  assert.equal(forecast([a],data).orders[0].supplier,'Fast');
});
test('invalid movements, duplicate suppliers and stale writes preserve previous inventory',()=>{
  const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
  const data=book();
  data.moves.push(move(3));
  const raw=saveBook(storage,null,data);
  assert.throws(()=>saveBook(storage,null,book()),/changed/);
  data.moves.push(move(-4));
  assert.throws(()=>saveBook(storage,raw,data),/Insufficient/);
  assert.equal(m.get(bookKey),raw);
  assert.throws(()=>book(supplier('P',0),supplier('p',10)));
  assert.throws(()=>book(supplier('P',0,offer('A',100,0))));
  assert.equal(euros('0.29'),29);
  for(const price of ['','1.005',-1])assert.throws(()=>euros(price));
});
test('printable drafts escape supplier and project names and omit competing bids',()=>{
  const data=book(supplier('<script>A</script>',0,offer('A',10)),supplier('Other',0,offer('A',200)));
  const doc=draftOrders(forecast([a],data),'<script>Job</script>');
  assert.doesNotMatch(doc,/<script>|Other/);
  assert.match(doc,/&lt;script&gt;Job/);
  assert.match(doc,/€0.40/);
});
