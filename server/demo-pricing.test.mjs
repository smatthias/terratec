import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pricingSensitivity} from '../shared/pricing-sensitivity.mjs';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';

const row=(id,revenueCents,costCents,freightCents)=>({id,name:id,site:'A',status:'On time',revenueCents,costCents,freightCents});

test('discounted quote suggestions meet targets without lowering original prices',()=>{
  const report={rows:[row('a',10000,8000,2000),row('b',20000,1000,0),row('pending',10000,8000,null)]};
  const saved=structuredClone(report);
  const r=pricingSensitivity(report,{targetBps:2000,discountBps:1000});
  assert.deepEqual(report,saved);
  assert.equal(r.rows[0].currentNetCents,9000);
  assert.equal(r.rows[0].currentMarginCents,-1000);
  assert.equal(r.rows[0].suggestedListCents,13889);
  assert.equal(r.rows[0].suggestedNetCents,12500);
  assert.equal(r.rows[0].suggestedMarginCents,2500);
  assert.equal(r.rows[0].suggestedMarginBps,2000);
  assert.equal(r.rows[1].suggestedListCents,20000);
  assert.equal(r.rows[1].increaseCents,0);
  assert.equal(r.rows[2].suggestedListCents,null);
  assert.equal(r.totals.pending,1);
  assert.equal(r.totals.covered,2);
  assert.equal(r.totals.currentNetCents,27000);
});

test('cent boundaries and every UI target/discount satisfy exact target inequalities',()=>{
  for(const targetBps of [0,1000,1500,2000,2500,3000,5000]){
    for(const discountBps of [0,500,1000,2000,5000]){
      for(const cost of [0,1,2,7,99,100,101,9999]){
        const {rows:[r]}=pricingSensitivity({rows:[row('a',1,cost,1)]},{targetBps,discountBps});
        assert.ok(r.suggestedListCents>=r.listCents);
        assert.equal(r.suggestedNetCents,Number((BigInt(r.suggestedListCents)*BigInt(10000-discountBps)+5000n)/10000n));
        assert.ok(BigInt(r.suggestedMarginCents)*10000n>=BigInt(r.suggestedNetCents)*BigInt(targetBps));
      }
    }
  }
  const {rows:[half]}=pricingSensitivity({rows:[row('half',1,0,0)]},{discountBps:5000});
  assert.equal(half.currentNetCents,1);
  assert.equal(half.suggestedListCents,1);
  assert.equal(half.increaseCents,0);
  const {rows:[zero]}=pricingSensitivity({rows:[row('zero',0,0,0)]});
  assert.equal(zero.suggestedNetCents,1);
  assert.equal(zero.belowTarget,true);
});

test('invalid inputs and unsupported price precision fail explicitly',()=>{
  const report={rows:[row('a',100,10,0)]};
  assert.throws(()=>pricingSensitivity(report,{targetBps:10000}),/0 to 50/);
  assert.throws(()=>pricingSensitivity(report,{discountBps:0.5}),/0 to 50/);
  assert.throws(()=>pricingSensitivity({rows:[report.rows[0],report.rows[0]]}),/pricing row/);
  assert.throws(()=>pricingSensitivity({rows:[row('a',100,10,-1)]}),/pricing row/);
  assert.throws(()=>pricingSensitivity({rows:[row('a',0,Number.MAX_SAFE_INTEGER,1)]},{targetBps:5000}),/precision/);
});

test('pricing scenarios retain fleet files, reuse margin inputs and reconcile covered totals',async()=>{
  const config=options(['--scenario','pricing','--count','50']);
  const demo=await generateDemo(config);
  assert.deepEqual(demo.files,(await generateDemo({...config,scenario:'fleet'})).files);
  assert.deepEqual(demo.manifest.margins,(await generateDemo({...config,scenario:'margins'})).manifest.margins);
  for(const vehicle of ['small','large']){
    const report=pricingSensitivity(demo.manifest.margins[vehicle],{targetBps:2500,discountBps:500});
    assert.equal(report.rows.length,50);
    assert.equal(report.totals.covered+report.totals.pending,50);
    const covered=report.rows.filter(r=>r.freightCents!==null);
    for(const key of ['currentNetCents','currentMarginCents','suggestedNetCents','suggestedMarginCents','increaseCents'])
      assert.equal(report.totals[key],covered.reduce((n,r)=>n+r[key],0));
    assert.ok(covered.every(r=>BigInt(r.suggestedMarginCents)*10000n>=BigInt(r.suggestedNetCents)*2500n));
  }
});

test('temporary pricing dashboard is served with controls and a workspace link',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-pricing-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({scenario:'pricing',count:12},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/pricing.html/);
  const response=await fetch(demo.url+'/pricing.html');
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/Suggested after discount/);
  assert.match(html,/id="resetPricing"/);
  assert.match(html,/function pricingSensitivity/);
});
