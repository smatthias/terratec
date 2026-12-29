import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {launchChromium,INSTALL_HINT} from './launch-browser.mjs';
import {generateDemo} from './demo-seed.mjs';
import {launchDemo} from './demo-server.mjs';
import {deliveryPage} from './demo-delivery.mjs';
import {marginsPage} from './demo-margins.mjs';
import {pricingPage} from './demo-pricing.mjs';
import {comparisonPage} from './demo-comparison.mjs';
import {stressPage} from './demo-stress.mjs';
import {pricingSensitivity} from '../shared/pricing-sensitivity.mjs';
import {scenarioComparison} from '../shared/scenario-comparison.mjs';
import {costStress} from '../shared/cost-stress.mjs';

const output='test-results',errors=[],externalOrigins=[];
const evidence={version:1,synthetic:true,status:'running',revision:process.env.GITHUB_SHA||null,checks:[],
  scope:'Chromium interaction checks for source-generated synthetic Phase IV dashboards, not physical trials or provider evidence.'};
let browser,page,demo;
const money=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n/100);
async function screenshot(name){await page.screenshot({path:output+'/phase4-'+name+'.png',fullPage:true});}
try{
  await mkdir(output,{recursive:true});
  browser=await launchChromium(['--no-sandbox','--disable-dev-shm-usage']);
  evidence.chromium=browser.version();
  page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(['http:','https:'].includes(url.protocol)&&url.hostname!=='127.0.0.1'){
      externalOrigins.push(url.origin);await route.abort();
    }else await route.continue();
  });
  const {manifest:{delivery}}=await generateDemo({scenario:'delivery',count:50});
  const {manifest:{margins}}=await generateDemo({scenario:'margins',count:50});

  await page.setContent(deliveryPage(delivery));
  assert.equal(await page.locator('#rows tr').count(),50);
  await page.locator('#vehicle').selectOption('large');
  assert.ok((await page.locator('#metrics').textContent()).includes(delivery.large.totals.scheduled+' / 50'));
  await page.locator('#risks').check();
  assert.equal(await page.locator('#rows tr').count(),delivery.large.rows.filter(r=>r.reason!=='On time').length);
  await page.locator('#risks').uncheck();
  assert.equal(await page.locator('#rows tr').count(),50);
  await screenshot('delivery');evidence.checks.push('Delivery capacity selection and risk filtering');

  await page.setContent(marginsPage(margins));
  await page.locator('#vehicle').selectOption('large');
  assert.ok((await page.locator('#metrics').textContent()).includes(margins.large.totals.covered+' / 50'));
  await page.locator('#risks').check();
  assert.equal(await page.locator('#rows tr').count(),margins.large.rows.filter(r=>r.belowTarget!==false).length);
  await screenshot('margins');evidence.checks.push('Allocated margin coverage and target filtering');

  await page.setContent(pricingPage(margins));
  const initialPricing=await page.locator('#metrics').textContent();
  await page.locator('#vehicle').selectOption('large');
  await page.locator('#target').selectOption('2500');
  await page.locator('#discount').selectOption('1000');
  const price=pricingSensitivity(margins.large,{targetBps:2500,discountBps:1000});
  assert.ok((await page.locator('#metrics').textContent()).includes(money(price.totals.increaseCents)));
  await page.locator('#risks').check();
  assert.equal(await page.locator('#rows tr').count(),price.rows.filter(r=>r.belowTarget!==false).length);
  await page.locator('#resetPricing').click();
  assert.equal(await page.locator('#metrics').textContent(),initialPricing);
  assert.equal(await page.locator('#vehicle').inputValue(),'small');
  assert.equal(await page.locator('#target').inputValue(),'1500');
  assert.equal(await page.locator('#discount').inputValue(),'0');
  assert.equal(await page.locator('#risks').isChecked(),false);
  await screenshot('pricing');evidence.checks.push('Pricing target, discount, filter and native form reset');

  await page.setContent(comparisonPage(margins));
  const comparison=scenarioComparison(margins);
  assert.equal(await page.locator('#comparisons tr').count(),4);
  assert.equal(await page.locator('#details tr').count(),comparison.commonIds.length);
  assert.equal(await page.locator('#coverage tr').count(),50-comparison.commonIds.length);
  assert.equal(await page.locator('#empty').isVisible(),false);
  await page.locator('#target').selectOption('2500');
  await page.locator('#scenario').selectOption('large-1000');
  await page.locator('#excluded').uncheck();
  assert.equal(await page.locator('#coverage tr').count(),50);
  await page.locator('#resetComparison').click();
  assert.equal(await page.locator('#target').inputValue(),'1500');
  assert.equal(await page.locator('#scenario').inputValue(),'small-0');
  assert.equal(await page.locator('#excluded').isChecked(),true);
  await screenshot('comparison');
  const empty=structuredClone(margins);for(const row of empty.small.rows)row.freightCents=null;
  await page.setContent(comparisonPage(empty));
  assert.equal(await page.locator('#empty').isVisible(),true);
  assert.equal(await page.locator('#details tr').count(),0);
  evidence.checks.push('Common-job comparison, coverage, reset and empty-cohort warning');

  await page.setContent(stressPage(margins));
  const initialStress=await page.locator('#metrics').textContent(),initialBridge=await page.locator('#bridge').textContent();
  await page.locator('#vehicle').selectOption('large');
  await page.locator('#production').selectOption('2000');
  await page.locator('#freight').selectOption('5000');
  await page.locator('#target').selectOption('2500');
  await page.locator('#discount').selectOption('1000');
  const stressed=costStress(margins.large,{productionBps:2000,freightBps:5000,targetBps:2500,discountBps:1000});
  assert.ok((await page.locator('#bridge').textContent()).includes(money(stressed.totals.lossCents)));
  await page.locator('#risks').check();
  assert.equal(await page.locator('#rows tr').count(),stressed.totals.lossMaking+stressed.totals.pending);
  await page.locator('#resetStress').click();
  assert.equal(await page.locator('#metrics').textContent(),initialStress);
  assert.equal(await page.locator('#bridge').textContent(),initialBridge);
  assert.equal(await page.locator('#risks').isChecked(),false);
  await screenshot('stress');evidence.checks.push('Cost stress bridge, loss filter and native form reset');

  demo=await launchDemo({scenario:'phase4',count:12});
  assert.equal((await page.goto(demo.url+'/phase4.html')).status(),200);
  assert.equal(await page.locator('#checks article').count(),10);
  assert.equal(await page.locator('tbody tr').count(),18);
  await page.locator('#failed').check();
  assert.equal(await page.locator('#checks article:visible').count(),0);
  await page.locator('#failed').uncheck();
  assert.equal(await page.locator('#checks article:visible').count(),10);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('a[download]').click()]);
  const report=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(report.passed,true);assert.equal(report.synthetic,true);assert.equal(report.count,12);
  assert.equal(Object.keys(report.snapshots).length,11);
  assert.deepEqual(report.acceptance.stages.filter(s=>s.status==='accepted').length,report.acceptance.accepted);
  assert.equal(report.revision,process.env.GITHUB_SHA||null);
  await page.setViewportSize({width:390,height:844});
  await screenshot('validation-mobile');evidence.checks.push('Validation failure filter, JSON download, revision and release-stage snapshot');
  assert.deepEqual(errors,[]);assert.deepEqual(externalOrigins,[]);
  evidence.status='passed';console.log('Phase IV Chromium passed: '+evidence.checks.length+' dashboard workflows');
}catch(error){
  evidence.status=error.message.includes(INSTALL_HINT)?'blocked':'failed';evidence.error=error.message;
  await page?.screenshot({path:output+'/phase4-browser-failure.png',fullPage:true}).catch(()=>{});
  console.error(error.stack??error);process.exitCode=1;
}finally{
  evidence.errors=errors;evidence.externalOrigins=externalOrigins;
  await browser?.close().catch(()=>{});await demo?.close();
  await mkdir(output,{recursive:true});await writeFile(output+'/phase4-browser.json',JSON.stringify(evidence,null,2)+'\n');
}
