import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {dateAfter,inventoryPlan,inventoryAt} from '../shared/inventory-plan.mjs';

const config=options(['--scenario','inventory','--count','50']);
const {manifest:{inventory:d},files}=await generateDemo(config);
const view=(policy,delay=0,date=d.deadline)=>inventoryAt(d.plans,date,policy,delay);

test('procurement replay preserves the fleet and reconciles every job and sheet',async()=>{
  assert.deepEqual(files,(await generateDemo({...config,scenario:'fleet'})).files);
  assert.deepEqual(d,(await generateDemo(config)).manifest.inventory);
  const rows=view('none').rows;
  assert.equal(new Set(rows.flatMap(r=>r.requests.map(q=>q.job))).size,50);
  assert.equal(rows.reduce((n,r)=>n+r.need,0),283);
  assert.equal(view('none').totals.backlog,206);
});

test('delivery first covers the full workload and counts freight once per supplier and site',()=>{
  const cost=view('cheapest').totals,fast=view('timely').totals;
  assert.equal(cost.backlog,164);
  assert.equal(fast.backlog,0);
  assert.equal(fast.spend-cost.spend,170640);
  for(const plan of d.plans){
    for(const order of plan.timely.orders){
      assert.equal(order.total,order.lines.reduce((a,l)=>a+l.packs*l.cents,order.delivery));
      assert.ok(order.lines.every(l=>l.quantity===l.pack*l.packs));
    }
  }
});

test('replay accounts for delayed receipts without erasing missed deadlines or issuing negative balances',()=>{
  const initial=view('timely',2,d.start);
  assert.equal(initial.totals.received,0);
  assert.equal(view('timely',2).totals.backlog,189);
  for(let i=0;i<=8;i++){
    const {rows}=view('timely',2,dateAfter(d.start,i));
    for(const r of rows){
      assert.equal(r.opening+r.received,r.issued+r.stock);
      assert.ok(r.stock>=0&&r.issued>=0&&r.backlog>=0);
      assert.equal(r.value,r.stock*r.unitCents);
    }
  }
  const end=view('timely',2,d.end).totals;
  assert.equal(end.late,196);
  assert.equal(end.backlog,0);
  assert.deepEqual(view('timely',2,d.start),initial);
});

test('earliest late supply is used when the deadline is impossible and missing coverage stays explicit',()=>{
  const item={sku:'oak',unitCents:100,requests:[{date:d.start,quantity:1}]};
  const book={version:1,moves:[],minimums:[],suppliers:[1,3].map(days=>({name:'S'+days,delivery:0,
    offers:[{sku:'oak',days,pack:1,cents:100-days}]}))};
  const p=inventoryPlan(d.start,[item],book);
  assert.equal(p.timely.orders[0].supplier,'S1');
  assert.equal(p.cheapest.orders[0].supplier,'S3');
  assert.throws(()=>inventoryPlan(d.start,[item,item],book),/SKU/);
  const missing=inventoryPlan(d.start,[item],{...book,suppliers:[]});
  assert.throws(()=>inventoryAt([missing],d.start),/coverage/);
  assert.throws(()=>view('unknown'),/projection/);
});

test('temporary workspace links the inventory dashboard',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-inventory-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo(config,web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/inventory.html/);
  assert.match(await (await fetch(demo.url+'/inventory.html')).text(),/Supplier offers/);
});
