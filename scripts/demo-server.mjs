import {collectPhase4,phase4Report,phase4Page} from './phase4-validation.mjs';
import {stressPage} from './demo-stress.mjs';
import {comparisonPage} from './demo-comparison.mjs';
import {pricingPage} from './demo-pricing.mjs';
import {marginsPage} from './demo-margins.mjs';
import {deliveryPage} from './demo-delivery.mjs';
import {inventoryPage} from './demo-inventory.mjs';
import {maintenancePage} from './demo-maintenance.mjs';
import {nestingPage} from './demo-nesting.mjs';
import {optimizationPage} from './demo-optimization.mjs';
import {evidence,evidencePage} from './demo-evidence.mjs';
import {controlPlans,controlsPage} from './demo-controls.mjs';
import {businessPage} from './demo-business.mjs';
import {recoveryPage} from './demo-recovery.mjs';
import {commercialPage} from './demo-commercial.mjs';
import {lifecyclePage} from './demo-lifecycle.mjs';
import {fleetPage} from './demo-fleet.mjs';
import {portfolioPage} from './demo-portfolio.mjs';
import {cp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {makeServer} from '../server/index.mjs';
import {createSandbox,options} from './demo-seed.mjs';

export async function launchDemo(config,dist=fileURLToPath(new URL('../dist/',import.meta.url))){
  const {root,dataDir,manifest}=await createSandbox(config);
  const staticDir=join(root,'web');
  let server;
  async function close(){
    if(server?.listening)await new Promise(resolve=>server.close(resolve));
    await rm(root,{recursive:true,force:true});
  }
  try{
    await cp(dist,staticDir,{recursive:true,errorOnExist:true,force:false});
    const index=join(staticDir,'index.html');
    const page=await readFile(index,'utf8');
    if(!page.includes('<body>')||!page.includes('<title>'))throw Error('Missing demo page template');
    let navigation='';
    if(manifest.fleet){
      await writeFile(join(staticDir,'fleet.html'),fleetPage(manifest),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/fleet.html" target="_blank" rel="noopener">Virtual fleet ↗</a> · ';
    }
    if(manifest.portfolios){
      await writeFile(join(staticDir,'portfolio.html'),portfolioPage(manifest),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/portfolio.html" target="_blank" rel="noopener">Customer portfolios ↗</a> · ';
    }
    if(manifest.recovery){
      await writeFile(join(staticDir,'recovery.html'),recoveryPage(manifest.recovery),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/recovery.html" target="_blank" rel="noopener">Workshop recovery ↗</a> · ';
    }
    if(manifest.margins){
      await writeFile(join(staticDir,'margins.html'),marginsPage(manifest.margins),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/margins.html" target="_blank" rel="noopener">Delivery costs and margins ↗</a> · ';
    }
    if(manifest.delivery){
      await writeFile(join(staticDir,'delivery.html'),deliveryPage(manifest.delivery),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/delivery.html" target="_blank" rel="noopener">Delivery planning ↗</a> · ';
    }
    if(manifest.inventory){
      await writeFile(join(staticDir,'inventory.html'),inventoryPage(manifest.inventory),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/inventory.html" target="_blank" rel="noopener">Inventory and suppliers ↗</a> · ';
    }
    if(manifest.maintenance){
      await writeFile(join(staticDir,'maintenance.html'),maintenancePage(manifest.maintenance),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/maintenance.html" target="_blank" rel="noopener">Machine health ↗</a> · ';
    }
    if(manifest.nesting){
      await writeFile(join(staticDir,'nesting.html'),nestingPage(manifest.nesting),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/nesting.html" target="_blank" rel="noopener">Material nesting ↗</a> · ';
    }
    if(manifest.optimization){
      await writeFile(join(staticDir,'optimization.html'),optimizationPage(manifest.optimization),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/optimization.html" target="_blank" rel="noopener">Production optimizer ↗</a> · ';
    }
    if(manifest.commercial){
      await writeFile(join(staticDir,'commercial.html'),commercialPage(manifest.commercial,!!manifest.business),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/commercial.html" target="_blank" rel="noopener">Orders and cash flow ↗</a> · ';
    }
    if(manifest.lifecycle){
      await writeFile(join(staticDir,'lifecycle.html'),lifecyclePage(manifest.lifecycle),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/lifecycle.html" target="_blank" rel="noopener">Production replay ↗</a> · ';
    }
    if(manifest.business){
      const report=await evidence({manifest,dataDir});
      await writeFile(join(staticDir,'validation.html'),evidencePage(report),{flag:'wx'});
      await writeFile(join(staticDir,'controls.html'),controlsPage(await controlPlans(manifest)),{flag:'wx'});
      await writeFile(join(staticDir,'business.html'),businessPage(manifest),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/business.html" target="_blank" rel="noopener">Business scenarios ↗</a> · ';
    }
    if(manifest.scenario==='pricing'){
      await writeFile(join(staticDir,'pricing.html'),pricingPage(manifest.margins),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/pricing.html" target="_blank" rel="noopener">Pricing sensitivity ↗</a> · ';
    }
    if(manifest.scenario==='comparison'){
      await writeFile(join(staticDir,'comparison.html'),comparisonPage(manifest.margins),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/comparison.html" target="_blank" rel="noopener">Scenario comparison ↗</a> · ';
    }
    if(manifest.scenario==='stress'){
      await writeFile(join(staticDir,'stress.html'),stressPage(manifest.margins),{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/stress.html" target="_blank" rel="noopener">Cost stress testing ↗</a> · ';
    }
    if(manifest.scenario==='phase4'){
      const report=await phase4Report(await collectPhase4({seed:manifest.seed,count:manifest.count}));
      await writeFile(join(staticDir,'phase4.html'),phase4Page(report),{flag:'wx'});
      await writeFile(join(staticDir,'phase4.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
      navigation='<a style="pointer-events:auto;color:inherit" href="/phase4.html" target="_blank" rel="noopener">Phase IV validation ↗</a> · ';
    }
    const label='<aside style="position:fixed;bottom:0;right:0;z-index:2147483647;background:#ffda75;color:#171f28;padding:3px 8px;font:700 12px system-ui;pointer-events:none">'+navigation+'SYNTHETIC DEMO · Temporary data</aside>';
    await writeFile(index,page.replace('<title>','<title>DEMO · ').replace('<body>','<body>'+label));
    server=makeServer({dataDir,staticDir,reviewers:''});
    await new Promise((resolve,reject)=>{
      server.once('error',reject);
      server.listen(0,'127.0.0.1',resolve);
    });
    return {root,manifest,url:'http://127.0.0.1:'+server.address().port,close};
  }catch(e){await close();throw e;}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const demo=await launchDemo(options(process.argv.slice(2)));
  console.log('SYNTHETIC DEMO · '+demo.manifest.count+' jobs · planning date '+demo.manifest.day);
  console.log(demo.url);
  if(demo.manifest.business)console.log(demo.url+'/business.html',demo.url+'/controls.html',demo.url+'/validation.html');
  if(demo.manifest.scenario==='phase4')console.log(demo.url+'/phase4.html',demo.url+'/phase4.json');
  if(demo.manifest.scenario==='stress')console.log(demo.url+'/stress.html');
  if(demo.manifest.scenario==='comparison')console.log(demo.url+'/comparison.html');
  if(demo.manifest.scenario==='pricing')console.log(demo.url+'/pricing.html');
  if(demo.manifest.margins)console.log(demo.url+'/margins.html');
  if(demo.manifest.delivery)console.log(demo.url+'/delivery.html');
  if(demo.manifest.inventory)console.log(demo.url+'/inventory.html');
  if(demo.manifest.maintenance)console.log(demo.url+'/maintenance.html');
  if(demo.manifest.nesting)console.log(demo.url+'/nesting.html');
  if(demo.manifest.optimization)console.log(demo.url+'/optimization.html');
  if(demo.manifest.recovery)console.log(demo.url+'/recovery.html');
  if(demo.manifest.commercial)console.log(demo.url+'/commercial.html');
  if(demo.manifest.lifecycle)console.log(demo.url+'/lifecycle.html');
  if(demo.manifest.fleet)console.log(demo.url+'/fleet.html');
  if(demo.manifest.portfolios)console.log(demo.url+'/portfolio.html');
  console.log('Press Ctrl+C to stop and remove the temporary workspace.');
  const stop=async()=>{
    process.off('SIGINT',stop);process.off('SIGTERM',stop);
    await demo.close();
  };
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
