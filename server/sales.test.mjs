import {costing,profitability,orderCsv} from '../shared/order-costs.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeServer} from './index.mjs';
import {jobStore} from './job-store.mjs';
import {checkStorage} from './storage-check.mjs';
import {validateProject} from '../shared/project.mjs';
import {exportJobBackup} from '../shared/job-backup.mjs';
import {compareQuotes,money,customerSummary,customerKey,decimalUnits,salesTotals,quoteKey,customerQuote} from '../shared/sales.mjs';

const base=validateProject({schemaVersion:1,units:'m',name:'Source',room:{width:6,depth:4,height:3}});
const project=validateProject({...base,room:{...base.room,furniture:[{id:'a',name:'Cabinet',type:'cabinet',
  width:.9,height:1.2,depth:.5,thickness:.018,shelves:1,x:0,z:0,rotation:0}]}});
const pricing={currency:'EUR',sheetRates:{oak:10000,birch:20000,white:30000},
  handleUnitCents:250,labourHourlyCents:6000,labourMinutesPerPanel:5,markupBps:1000};
async function setup(t,accept=true){
  const dir=await mkdtemp(join(tmpdir(),'terratec-sales-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=jobStore(dir),job=await store.create({name:'Studio',project});
  const quoted=await store.quote(job.id,{revision:1,expectedRevision:1,expectedQuoteCount:0,pricing,
    details:{customer:'Customer <script>1</script>',reference:'QU-17',notes:'private note'}});
  const quoteId=quoted.revisions[0].quotes[0].id;
  const event={revision:1,expectedRevision:1,quoteId,actor:'Workshop',note:'Fixture'};
  if(accept){
    await store.quoteStatus(job.id,{...event,status:'sent',expectedEvent:0});
    await store.quoteStatus(job.id,{...event,status:'accepted',expectedEvent:1});
  }
  const [row]=await store.sales(),key=quoteKey(row);
  const input={action:'convert',key,discountBps:500,taxBps:1900,confirmed:true,
    sourceSha256:row.sourceSha256,expectedTotal:salesTotals(row,500,1900).total};
  return {dir,store,input,row,job};
}

test('rates round once per step, avoid floating point errors and exclude tax from margin',()=>{
  const row={totalCents:10005,costCents:9000};
  const t=salesTotals(row,1000,1900);
  assert.deepEqual([t.discount,t.net,t.tax,t.total,t.profit],[1001,9004,1711,10715,4]);
  assert.equal(t.margin,400/9004);
  assert.equal(salesTotals(row,10000).margin,null);
  assert.equal(decimalUnits('0.29'),29);
  for(const s of ['-1','1.111','1e2',''])assert.throws(()=>decimalUnits(s));
  for(const bps of [-1,1.1,10001,'0'])assert.throws(()=>salesTotals(row,bps));
});

test('customer print protects internal cost and notes, separates currencies and customer IDs',async t=>{
  const {row}=await setup(t);
  const html=customerQuote(row,salesTotals(row,500,1900));
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/private note|<script>/i);
  assert.doesNotMatch(html.split('</style>').at(-1),/margin|markup|profit|labour|costing/i);
  assert.match(html,/Discount \(5%\)/);
  assert.notEqual(customerKey({...row,customerId:'1'}),customerKey({...row,customerId:'2'}));
  const groups=customerSummary([row,{...row,currency:'USD',order:{total:500,paid:200}}]);
  assert.deepEqual(groups.map(g=>g.balance),[0,300]);
});

test('only accepted current original quotes convert with matching source and terms',async t=>{
  const draft=await setup(t,false);
  await assert.rejects(draft.store.sales(draft.input),/accepted/);
  const {store,input,job}=await setup(t);
  for(const patch of [{expectedTotal:1},{confirmed:false},{sourceSha256:'changed'},{taxBps:-1}])
    await assert.rejects(store.sales({...input,...patch}));
  const backup=JSON.parse(await exportJobBackup(await store.read(job.id)));
  const copy=await store.restore(backup);
  const restored=(await store.sales()).find(q=>q.jobId===copy.id);
  await assert.rejects(store.sales({...input,key:quoteKey(restored)}),/original/);
  await store.revise(job.id,{expectedRevision:1,project:{...project,name:'Changed'}});
  await assert.rejects(store.sales(input),/latest/);
});

test('order and payment races commit once, retain original quote and survive restart',async t=>{
  const {dir,store,input,job}=await setup(t);
  const before=await store.read(job.id);
  const results=await Promise.allSettled([store.sales(input),store.sales(input)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const [{order}]=await store.sales();
  const pay={action:'payment',key:input.key,orderId:order.id,expectedCount:0,reference:'BANK-1',amount:100};
  const payments=await Promise.allSettled([store.sales(pay),store.sales(pay)]);
  assert.equal(payments.filter(r=>r.status==='fulfilled').length,1);
  const reopened=jobStore(dir);
  await assert.rejects(reopened.sales({...pay,expectedCount:1,reference:'bank-1'}),/already recorded/);
  await assert.rejects(reopened.sales({...pay,expectedCount:1,amount:order.total,reference:'BANK-2'}),/balance/);
  await reopened.sales({...pay,expectedCount:1,amount:order.total-100,reference:'BANK-2'});
  const [summary]=customerSummary(await jobStore(dir).sales());
  assert.equal(summary.balance,0);
  assert.equal(summary.paid,input.expectedTotal);
  assert.deepEqual(await store.read(job.id),before);
});

test('damaged order store blocks reads and writes and is reported by storage diagnostics',async t=>{
  const {dir,store,input}=await setup(t);
  await store.sales(input);
  const path=join(dir,'sales-orders.json'),data=JSON.parse(await readFile(path));
  data.orders[0].paid=999;
  const broken=JSON.stringify(data);
  await writeFile(path,broken);
  await assert.rejects(store.sales(),/validation/);
  await assert.rejects(store.sales(input),/validation/);
  assert.ok((await checkStorage(dir)).issues.some(i=>i.code==='SALES_INVALID'));
  assert.equal(await readFile(path,'utf8'),broken);
});

test('sales HTTP contract enforces limits and reports stale conversions',async t=>{
  const {dir,input}=await setup(t);
  const server=makeServer({dataDir:dir});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const url='http://127.0.0.1:'+server.address().port+'/api/sales';
    const post=(body,type='application/json')=>fetch(url,{method:'POST',headers:{'Content-Type':type},body});
    assert.equal((await post('{}','text/plain')).status,415);
    assert.equal((await post('{')).status,400);
    assert.equal((await post(' '.repeat(4097))).status,413);
    assert.equal((await post(JSON.stringify(input))).status,200);
    assert.equal((await post(JSON.stringify(input))).status,409);
    assert.equal((await (await fetch(url)).json())[0].order.total,input.expectedTotal);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

test('quote comparison keeps customer and currency boundaries and exact cent display',()=>{
  const q={customerId:'1',currency:'EUR',totalCents:13500,panels:4,sheets:2};
  assert.deepEqual(compareQuotes(q,{...q,totalCents:15000,panels:5}),{amount:-1500,panels:-1,sheets:0});
  assert.throws(()=>compareQuotes(q,{...q,currency:'USD'}));
  assert.throws(()=>compareQuotes(q,{...q,customerId:'2'}));
  assert.equal(money(-5,'EUR'),'-€0.05');
  assert.match(money(Number.MAX_SAFE_INTEGER,'EUR'),/\.91$/);
});

const values={materials:5000,hardware:450,other:50,labourMinutes:90,labourRate:4000,
  machineMinutes:30,machineRate:5000,targetBps:2000};

test('labour and machine minutes round separately and a target margin rounds price upwards',()=>{
  const actual=costing(values,16000,12500);
  assert.deepEqual(actual,{labour:6000,machine:2500,cost:14000,variance:1500,profit:2000,
    margin:12.5,target:17500,shortfall:1500});
  const loss=costing({...values,labourMinutes:1,labourRate:30,machineMinutes:0},0,0);
  assert.equal(loss.labour,1);
  assert.equal(loss.margin,null);
  assert.equal(loss.target,6877);
  assert.equal(loss.profit,-5501);
  for(const patch of [{machineMinutes:1.5},{hardware:-1},{other:NaN},{targetBps:10000},{extra:1}])
    assert.throws(()=>costing({...values,...patch},0,0));
});

test('actuals persist across restart, stale writes conflict, and corrections do not double count',async t=>{
  const {store,input,dir,job}=await setup(t);
  const [q]=await store.sales(input),before=await store.read(job.id);
  const body={action:'costs',key:input.key,orderId:q.order.id,values,note:'Internal work log',expectedCount:0};
  const writes=await Promise.allSettled([store.sales(body),store.sales(body)]);
  assert.equal(writes.filter(w=>w.status==='fulfilled').length,1);
  const reopened=jobStore(dir);
  const [saved]=await reopened.sales();
  assert.deepEqual(saved.order.costHistory[0].values,values);
  assert.doesNotMatch(customerQuote(saved,saved.order),/Internal work log|labour|machineRate/);
  const [corrected]=await reopened.sales({...body,expectedCount:1,note:'Correction',values:{...values,other:150}});
  assert.equal(corrected.order.costHistory.length,2);
  assert.equal(corrected.order.total,q.order.total);
  assert.equal(corrected.order.paid,0);
  assert.deepEqual(await reopened.read(job.id),before);
  const report=profitability([corrected]);
  assert.equal(report.orders[0].cost,14100);
  assert.equal(report.currencies[0].actualProfit,q.order.net-14100);
  assert.equal(report.projects[0].actualProfit,q.order.net-14100);
  assert.equal(report.orders[0].variance,14100-q.costCents);
});

test('cost updates require a matching order, complete input and a valid reference',async t=>{
  const {store,input}=await setup(t);
  const body={action:'costs',key:input.key,orderId:'wrong',values,note:'Log',expectedCount:0};
  await assert.rejects(store.sales(body),/changed/);
  const [q]=await store.sales(input);
  await assert.rejects(store.sales(body),/changed/);
  for(const patch of [{values:null},{note:''},{values:{...values,materials:'1'}},{values:{...values,targetBps:10000}}])
    await assert.rejects(store.sales({...body,orderId:q.order.id,...patch}));
  assert.deepEqual(await store.sales(),[q]);
});

test('profit reports separate currencies, restored quotes, partial coverage and tax-inclusive balances',async t=>{
  const {store,input}=await setup(t);
  const [q]=await store.sales(input);
  const [paid]=await store.sales({action:'payment',key:input.key,orderId:q.order.id,amount:50,reference:'Paid',expectedCount:0});
  const costed={...paid,order:{...paid.order,costHistory:[{values,at:'2026-12-22'}]}};
  const other={...q,revision:2,quoteId:'other',order:{...q.order,id:'second'}};
  const draft={...q,order:null,status:'draft'};
  const report=profitability([costed,other,draft,{...draft,currency:'USD'},{...q,restored:true}]);
  const [eur,usd]=report.currencies;
  assert.equal(eur.quotes,3);
  assert.equal(eur.orders,2);
  assert.equal(eur.conversion,200/3);
  assert.equal(eur.balance,2*q.order.total-50);
  assert.equal(eur.actualProfit,q.order.net-14000);
  assert.equal(eur.recorded,1);
  assert.equal(eur.machineMinutes,30);
  assert.equal(eur.labourMinutes,90);
  assert.equal(usd.actualProfit,null);
  assert.equal(report.projects[0].actualProfit,null);
  assert.equal(report.orders.length,2);
  assert.equal(report.orders[1].recordedAt,null);
});

test('order CSV labels units, protects text cells and leaves unreported costs empty',async t=>{
  const {store,input}=await setup(t);
  const [q]=await store.sales(input);
  const csv=orderCsv(profitability([{...q,jobName:' =SUM(2,3)"\njob'}]));
  assert.match(csv,/labourRateCentsPerHour/);
  assert.match(csv,/marginPercent/);
  assert.equal(csv.trim().split('\r\n').length,2);
  assert.ok(csv.includes('"\' =SUM(2,3)"" job"'));
  assert.ok(csv.endsWith(',,,,,\r\n'));
});

test('sales HTTP costs replay after payment without changing the amount owed',async t=>{
  const {dir,store,input}=await setup(t);
  const [q]=await store.sales(input);
  const server=makeServer({dataDir:dir});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const url='http://127.0.0.1:'+server.address().port+'/api/sales';
    const post=body=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const body={action:'costs',key:input.key,orderId:q.order.id,expectedCount:0,note:'Entry',values};
    assert.equal((await post(body)).status,200);
    assert.equal((await post(body)).status,409);
    assert.equal((await post({...body,expectedCount:1,values:{...values,other:-1}})).status,400);
    assert.equal((await post({...body,action:'payment',amount:1,reference:'R1'})).status,200);
    const [row]=await (await fetch(url)).json();
    assert.equal(row.order.costHistory.length,1);
    assert.equal(row.order.paid,1);
    assert.equal(row.order.total,q.order.total);
  }finally{await new Promise(resolve=>server.close(resolve));}
});

import {overview,renderOverview} from '../scripts/executive-dashboard.mjs';
import {workshopScheduleStore} from './workshop-schedule-store.mjs';
import {productionParts} from '../shared/production-board.mjs';
import {checks} from '../shared/workshop-quality.mjs';

test('workshop overview follows accepted quote through production, rework, payment and restore',async t=>{
  const {dir,store,input,job}=await setup(t);
  const [{order}]=await store.sales(input);
  const {id}=job,rev=job.revisions[0],parts=productionParts(rev.manifest);
  const base={revision:1,expectedRevision:1,actor:'Alex',note:'Workshop review'};
  await store.review(id,{...base,reviewer:'J'});
  const calendar={workingDays:[1],closedDates:[]};
  const resources=['machine','operator'].map(kind=>({id:kind,name:kind,kind,calendar}));
  const slot={id:'a',jobId:id,date:'2026-12-07',startMinute:480,endMinute:540,machineId:'machine',operatorId:'operator'};
  await workshopScheduleStore(dir).save({expectedRevision:0,resources,reservations:[
    slot,{...slot,id:'b',jobId:'external',startMinute:540,endMinute:600}]});
  const track=(status,expectedEvent)=>store.fulfil(id,{...base,workshop:'North',status,expectedEvent});
  await track('assigned',0);
  await track('in-production',1);
  const quality=(expectedCount,entry)=>store.quality(id,{...base,expectedCount,manifestSha256:rev.manifest.manifestSha256,
    index:0,lot:'B12',action:'pass',checked:checks,owner:'',severity:'',category:'',...entry});
  await quality(0,{action:'reject',lot:'A17',checked:['Dimensions'],owner:'Mika',severity:'Critical',category:'Surface and finish'});
  const before=await overview(dir);
  assert.deepEqual(before.issues,[]);
  assert.equal(before.jobs[0].critical,1);
  assert.equal(before.currencies[0].actualProfit,null);
  assert.deepEqual(before.schedule.unmatched,['external']);
  await assert.rejects(track('completed',2),/incomplete/);
  await quality(1,{action:'repair',checked:[],actor:'Mika',note:'Replacement'});
  for(let index=0;index<parts.length;index++)await quality(index+2,{index});
  const completed=await track('completed',2);
  const common={key:input.key,orderId:order.id,expectedCount:0};
  await store.sales({...common,action:'costs',values,note:'Work log'});
  await store.sales({...common,action:'payment',amount:order.total,reference:'Fixture'});
  const backup=JSON.parse(await exportJobBackup(completed));
  await assert.rejects(store.restore({...backup,backupSha256:'bad'}),/checksum/);
  await store.restore(backup);
  const result=await overview(dir);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual([result.verified,result.restored,result.jobs.length],[2,1,1]);
  const [j]=result.jobs,[g]=result.currencies;
  assert.deepEqual([j.status,j.passed,j.open],['completed',parts.length,0]);
  assert.deepEqual([g.orders,g.balance,g.actualProfit],[1,0,order.net-14000]);
  assert.deepEqual(result.release,before.release);
  j.name='<script>bad</script>';
  const html=renderOverview(result);
  assert.match(html,/&lt;script&gt;bad/);
  assert.doesNotMatch(html,/private note|<script>|Work log/);
  t.diagnostic('Two job backups with full history · '+result.elapsedMs+' ms');
});

test('dashboard distinguishes missing data from unreadable jobs, orders and schedules',async t=>{
  const {dir,store,job,input}=await setup(t);
  await store.sales(input);
  await writeFile(join(dir,'sales-orders.json'),'{');
  await writeFile(join(dir,'workshop-schedule.json'),'{');
  const result=await overview(dir);
  assert.equal(result.issues.length,2);
  assert.equal(result.currencies,null);
  assert.equal(result.schedule,null);
  await writeFile(join(dir,'jobs',job.id+'.json'),JSON.stringify({...job,id:'different'}));
  const invalid=await overview(dir);
  assert.equal(invalid.verified,0);
  assert.match(renderOverview(invalid),/Sales withheld/);
  const empty=await mkdtemp(join(tmpdir(),'overview-'));
  t.after(()=>rm(empty,{recursive:true,force:true}));
  assert.match(renderOverview(await overview(empty)),/No verified job data/);
  await assert.rejects(overview(join(empty,'missing')),/ENOENT/);
});
