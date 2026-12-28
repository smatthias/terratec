import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';
import {profitability} from '../shared/order-costs.mjs';

const config=options(['--scenario','business','--count','50']);
const {manifest:m,files}=await generateDemo(config);
const {business:b,commercial:c}=m;
const read=path=>JSON.parse(files.get(path));
const {orders}=read('sales-orders.json');
const {reservations}=read('workshop-schedule.json');

test('only accepted enquiries enter the production and sales pipelines',async()=>{
  assert.deepEqual((await generateDemo(config)).manifest,m);
  assert.equal(b.cases.length,50);
  assert.equal(orders.length,36);
  for(const row of b.cases){
    assert.ok(files.has('projects/'+row.project+'.timeline.json'));
    const accepted=row.decision==='accepted';
    assert.equal(orders.some(o=>o.quoteId===row.quote),accepted);
    assert.equal(m.fleet.rows.some(j=>j.jobId===row.job),accepted);
    if(!accepted)assert.ok(!reservations.some(s=>s.jobId===row.job));
  }
});

test('production uses the recovered schedule, including partial bookings',()=>{
  for(const line of m.lifecycle.lines){
    const slots=reservations.filter(s=>s.jobId===line.id);
    assert.deepEqual(line.slots,slots.map(s=>({machine:s.machineId,operator:s.operatorId,
      start:Date.parse(s.date)/60000+s.startMinute,end:Date.parse(s.date)/60000+s.endMinute})));
    const row=b.cases.find(j=>j.job===line.id);
    assert.equal(row.delivered,!line.unfilled);
    if(line.unfilled)assert.equal(row.paid,false);
  }
  assert.equal(b.cases.reduce((n,j)=>n+j.recovered,0),m.recovery.totals.recovered);
});

test('repair costs and posted balances follow the same inspected job',()=>{
  assert.equal(b.delivered,22);
  assert.equal(b.paid,15);
  assert.equal(b.repaired,5);
  for(const [index,o] of orders.entries()){
    const line=m.lifecycle.lines.find(l=>l.id===o.jobId);
    const rev=read('jobs/'+o.jobId+'.json').revisions[0];
    assert.equal(o.payments.length,o.paid===o.total?2:1);
    if(o.payments.length===2)assert.ok(Date.parse(o.payments[1].at)>=line.arrival*60000);
    if(!line.arrival){assert.equal(o.costHistory,undefined);continue;}
    assert.ok(line.arrival>line.passed);
    assert.equal(Date.parse(rev.quality.at(-1).at),line.passed*60000);
    assert.equal(o.costHistory[0].values.labourMinutes,rev.quotes[0].costing.labourMinutes+(index%4)*15+(line.reject?55:0));
  }
  assert.equal(c.summary.gross,c.summary.paid+c.summary.balance);
});

test('business workspace serves linked views and reconciles the sales register',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-business-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({...config,count:12},web);
  t.after(demo.close);
  const get=path=>fetch(demo.url+path);
  assert.match(await (await get('/')).text(),/business.html/);
  const page=await (await get('/business.html')).text();
  for(const [,path] of page.matchAll(/href="([^"]+)"/g))assert.equal((await get(path)).status,200);
  assert.match(await (await get('/commercial.html')).text(),/business.html/);
  assert.deepEqual(profitability(await (await get('/api/sales')).json()).currencies[0],demo.manifest.commercial.summary);
});
