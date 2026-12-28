import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {forecast} from '../scripts/demo-commercial.mjs';
import {profitability} from '../shared/order-costs.mjs';

const config=options(['--scenario','commercial']);
const {manifest:{commercial:c},files}=await generateDemo(config);
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);

test('commercial fixtures repeat and leave ordinary portfolios unchanged',async()=>{
  assert.deepEqual((await generateDemo(config)).files,files);
  assert.equal((await generateDemo({scenario:'portfolio'})).files.has('sales-orders.json'),false);
  assert.equal(c.summary.quotes,11);
  assert.equal(c.summary.orders,8);
  assert.equal(c.summary.recorded,6);
  assert.equal(c.summary.actualProfit,c.summary.coveredNet-c.summary.actualCost);
  assert.equal(sum(c.items.filter(i=>i.recordedAt),'profit'),c.summary.actualProfit);
});

test('posted receipts and outstanding amounts reconcile to invoice cents',async()=>{
  for(const count of [1,12,50]){
    const {manifest:{commercial:{items,summary,day,overdue}},files}=await generateDemo({...config,count});
    const {orders}=JSON.parse(files.get('sales-orders.json'));
    assert.equal(sum(items,'balance'),summary.balance);
    assert.equal(sum(items.filter(i=>i.status==='Overdue'),'balance'),overdue);
    for(const i of items){
      const o=orders.find(o=>o.id===i.orderId);
      assert.equal(i.net+i.tax,i.gross);
      assert.equal(i.paid+i.balance,i.gross);
      assert.equal(i.paid,sum(o.payments,'amount'));
      assert.equal(o.payments[0].amount,i.deposit);
      assert.ok(o.payments.every(p=>p.at>=o.createdAt&&p.at.slice(0,10)<=day));
      assert.equal(i.status,!i.balance?'Paid':i.due<day?'Overdue':'Open');
    }
  }
});

test('cash scenarios exclude posted payments and separate unpaid production costs',()=>{
  assert.equal(sum(c.base,'receipts'),c.summary.balance);
  assert.equal(sum(c.stress,'receipts'),c.summary.balance-c.overdue);
  assert.equal(sum(c.base,'costs'),sum(c.items.filter(i=>!i.recordedAt),'estimatedCost'));
  assert.equal(c.base.at(-1).cumulative,115122);
  assert.equal(c.stress.at(-1).cumulative,-3673);
  const items=[{due:'2027-02-03',balance:123,expectedCost:0}];
  assert.equal(forecast(items,c.day,false)[5].receipts,123);
  assert.equal(sum(forecast(items,c.day,true),'receipts'),0);
});

test('sales API accepts the demo ledger and matches the commercial dashboard',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-commercial-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo(config,web);
  t.after(demo.close);
  const rows=await (await fetch(demo.url+'/api/sales')).json();
  assert.ok(rows.every(q=>!!q.order===(q.status==='accepted')));
  assert.deepEqual(profitability(rows).currencies[0],c.summary);
  assert.match(await (await fetch(demo.url)).text(),/commercial.html/);
  assert.match(await (await fetch(demo.url+'/commercial.html')).text(),/DEMO-INV-008/);
});
