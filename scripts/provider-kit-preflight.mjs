import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {readProviderFile} from '../server/read-provider-file.mjs';
import {providerConfiguration} from '../server/provider-configuration.mjs';
import {planStripeDraft} from '../server/stripe-draft-plan.mjs';
import {parseProjectJson,MAX_PROJECT_BYTES} from '../shared/project-json.mjs';
import {verifyBillingImport,MAX_BILLING_IMPORT_BYTES} from '../shared/billing-import-adapter.mjs';

export async function providerKitPreflight(directory,{env=process.env}={}){
  const root=resolve(directory),checks=[];
  const read=(name,limit)=>readProviderFile(join(root,name),limit,'Preparation input');
  async function check(name,run){
    try{checks.push({name,status:await run()});}
    catch{checks.push({name,status:'failed'});}
  }
  let preparation,source;
  const packets=[];
  await check('Preparation manifest',async()=>{
    preparation=JSON.parse(await read('preparation.json',65536));
    const p=preparation;
    return p.format==='terratec-provider-preparation'&&p.version===1&&p.synthetic===true&&
      p.networkRequestsMade===false&&p.providerRunsExecuted===false&&p.acceptanceComplete===false&&
      p.syntheticAcceptanceEvents===true&&Array.isArray(p.packets)&&p.packets.length===2&&
      typeof p.createdAt==='string'&&Number.isFinite(Date.parse(p.createdAt))?'passed':'failed';
  });
  await check('Source project',async()=>{
    source=parseProjectJson(await read('source.json',MAX_PROJECT_BYTES));return 'passed';
  });
  await check('Billing packet identities and source agreement',async()=>{
    if(checks[0].status!=='passed'||!source)return 'failed';
    for(const purpose of ['replay','recovery']){
      const file='stripe-'+purpose+'.packet.json';
      const meta=preparation.packets.find(p=>p.purpose===purpose&&p.file===file);
      if(!meta)return 'failed';
      const packet=await verifyBillingImport(await read(file,MAX_BILLING_IMPORT_BYTES));
      const e=packet.exchange;
      if(!isDeepStrictEqual(packet.context.revision.manifest.source,source)||
        meta.jobId!==e.source.jobId||meta.quoteId!==e.source.quoteId||meta.exportKey!==e.exportKey||
        meta.netCents!==e.netCents||meta.currency!==e.currency||e.customer.customerId!==preparation.customerId)return 'failed';
      packets.push(packet);
    }
    return packets.length===2&&new Set(packets.map(p=>p.exchange.exportKey)).size===2&&
      new Set(packets.map(p=>p.exchange.source.jobId)).size===2&&
      new Set(packets.map(p=>p.exchange.source.quoteId)).size===2?'passed':'failed';
  });
  await check('OpenAI instruction',async()=>{
    const instruction=await read('openai-instruction.txt',4096);
    return instruction.trim().length>0&&instruction.trim().length<=1000?'passed':'failed';
  });
  await check('Explicit sandbox customer and tax mapping',async()=>{
    let text;
    try{text=await read('stripe-mapping.json',16384);}catch(error){if(error.code==='ENOENT')return 'pending';throw error;}
    const mapping=JSON.parse(text);
    if(!mapping?.accountId||!mapping?.stripeCustomerId||!mapping?.tax?.mode)return 'pending';
    if(checks[2].status!=='passed')return 'failed';
    for(const packet of packets)await planStripeDraft(JSON.stringify(packet),mapping);
    return 'passed';
  });
  const config=providerConfiguration(env);
  await check('Stripe sandbox key configured',async()=>config.providers.billing.credentialsConfigured?'passed':'pending');
  await check('OpenAI key and model configured',async()=>config.providers.assistedDesign.status==='configured-not-verified'?'passed':'pending');
  await check('Persistent handoff location configured',async()=>typeof env.TERRATEC_DATA_DIR==='string'&&env.TERRATEC_DATA_DIR.trim()?'passed':'pending');
  const inputsValid=checks.slice(0,4).every(c=>c.status==='passed');
  const configurationComplete=checks.slice(4).every(c=>c.status==='passed');
  const readyForOperatorReview=inputsValid&&configurationComplete;
  return {format:'terratec-provider-preflight',version:1,synthetic:true,networkRequestsMade:false,
    acceptanceComplete:false,providerAcceptanceVerified:false,inputsValid,configurationComplete,readyForOperatorReview,
    checks,scope:'Unsigned local preparation consistency and configuration presence only; no provider, account, model permission or storage writability verification.'};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [directory,mode,...extra]=process.argv.slice(2);
    if(!directory||directory.startsWith('-')||extra.length||(mode!==undefined&&mode!=='--require-ready'))
      throw Error('Usage: node scripts/provider-kit-preflight.mjs KIT_DIRECTORY [--require-ready]');
    const report=await providerKitPreflight(directory);
    console.log(JSON.stringify(report,null,2));
    if(mode==='--require-ready'&&!report.readyForOperatorReview)process.exitCode=1;
  }catch{console.error('Unable to check preparation. Use KIT_DIRECTORY [--require-ready] with readable, bounded kit files.');process.exitCode=1;}
}
