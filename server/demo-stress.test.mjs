import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {costStress} from '../shared/cost-stress.mjs';
import {generateDemo,options} from '../scripts/demo-seed.mjs';
import {launchDemo} from '../scripts/demo-server.mjs';

const row=(id,freightCents=2000)=>({id,name:id,site:'A',status:'On time',revenueCents:15000,costCents:8000,freightCents});

test('cost bridge isolates production and freight changes without changing quotes or inputs',()=>{
  const source={rows:[row('a'),row('pending',null)]},saved=structuredClone(source);
  const report=costStress(source,{productionBps:1000,freightBps:2500,discountBps:1000});
  assert.deepEqual(source,saved);
  const r=report.rows[0],t=report.totals;
  assert.equal(r.currentNetCents,13500);
  assert.equal(r.stressedCostCents,8800);
  assert.equal(r.stressedFreightCents,2500);
  assert.equal(r.baselineMarginCents,3500);
  assert.equal(r.stressedMarginCents,2200);
  assert.equal(r.lossCents,1300);
  assert.equal(t.lossCents,t.productionIncreaseCents+t.freightIncreaseCents);
  assert.equal(t.lossCents,t.baselineMarginCents-t.stressedMarginCents);
  assert.equal(t.covered,1);
  assert.equal(t.pending,1);
  assert.equal(report.rows[1].stressedMarginCents,null);
  assert.equal(report.rows[1].suggestedListCents,null);
});

test('zero stress preserves contribution and half-cent costs round upward per job',()=>{
  const source={rows:[{...row('a',1),costCents:99}]};
  const zero=costStress(source,{productionBps:0,freightBps:0});
  assert.equal(zero.totals.lossCents,0);
  assert.equal(zero.totals.stressedMarginCents,zero.totals.baselineMarginCents);
  const half=costStress(source,{productionBps:5000,freightBps:5000}).rows[0];
  assert.equal(half.stressedCostCents,149);
  assert.equal(half.stressedFreightCents,2);
  assert.equal(half.lossCents,51);
  const pending=costStress({rows:[row('pending',null)]});
  assert.equal(pending.totals.covered,0);
  assert.equal(pending.totals.lossCents,0);
});

test('invalid rates and arithmetic overflow reject before reporting costs',()=>{
  const source={rows:[row('a')]};
  for(const productionBps of [-1,0.5,10001])assert.throws(()=>costStress(source,{productionBps}),/0 to 100/);
  assert.throws(()=>costStress(source,{freightBps:Infinity}),/0 to 100/);
  assert.throws(()=>costStress(source,{targetBps:9000}),/0 to 50/);
  assert.throws(()=>costStress({rows:[{...row('a',0),costCents:Number.MAX_SAFE_INTEGER}]},{productionBps:10000}),/precision/);
});

test('seeded stress keeps saved fleet files and reconciles every job and suggestion',async()=>{
  const config=options(['--scenario','stress','--count','50']);
  const demo=await generateDemo(config);
  assert.deepEqual(demo.files,(await generateDemo({...config,scenario:'fleet'})).files);
  assert.deepEqual(demo.manifest.margins,(await generateDemo({...config,scenario:'margins'})).manifest.margins);
  for(const vehicle of ['small','large']){
    for(const productionBps of [0,1000,2000,5000,10000]){
      const report=costStress(demo.manifest.margins[vehicle],{productionBps,freightBps:5000,targetBps:2500,discountBps:1000});
      const t=report.totals;
      assert.equal(t.covered+t.pending,50);
      assert.equal(t.lossCents,t.productionIncreaseCents+t.freightIncreaseCents);
      assert.equal(t.lossCents,t.baselineMarginCents-t.stressedMarginCents);
      assert.equal(t.lossCents,report.rows.reduce((n,r)=>n+(r.lossCents??0),0));
      for(const r of report.rows.filter(r=>r.freightCents!==null)){
        assert.ok(r.stressedMarginCents<=r.baselineMarginCents);
        const net=r.suggestedMarginCents+r.stressedCostCents+r.stressedFreightCents;
        assert.ok(BigInt(r.suggestedMarginCents)*10000n>=BigInt(net)*2500n);
      }
    }
  }
});

test('temporary stress dashboard is linked and exposes cost controls and pending assumptions',async t=>{
  const web=await mkdtemp(join(tmpdir(),'tt-stress-'));
  t.after(()=>rm(web,{recursive:true,force:true}));
  await writeFile(join(web,'index.html'),'<title>Demo</title><body>test</body>');
  const demo=await launchDemo({scenario:'stress',count:12},web);
  t.after(demo.close);
  assert.match(await (await fetch(demo.url)).text(),/stress.html/);
  const response=await fetch(demo.url+'/stress.html');
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/Stressed production/);
  assert.match(html,/id="resetStress"/);
  assert.match(html,/outside contribution totals/);
  assert.equal((await fetch(demo.url+'/margins.html')).status,200);
});
