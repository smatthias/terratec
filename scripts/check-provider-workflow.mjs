import {readProviderFile} from '../server/read-provider-file.mjs';
import {MAX_BILLING_IMPORT_BYTES} from '../shared/billing-import-adapter.mjs';
import {checkOpenAIWorkflow,checkStripeReplay,checkStripeRecovery} from '../server/provider-acceptance.mjs';
import {parseProjectJson,MAX_PROJECT_BYTES} from '../shared/project-json.mjs';
import {planStripeDraft} from '../server/stripe-draft-plan.mjs';
import {connectStripeSandbox} from '../server/stripe-sandbox-receiver.mjs';
import {providerConfiguration} from '../server/provider-configuration.mjs';

const usage='node scripts/check-provider-workflow.mjs openai PROJECT.json "INSTRUCTION" --run-provider | stripe PACKET.json MAPPING.json EXPECTED_REVISION --run-provider | stripe-recovery PACKET.json MAPPING.json 0 --run-provider';
try{
  const [provider,first,second,...rest]=process.argv.slice(2);
  if(provider==='--help'){if(first)throw Error(usage);console.log(usage);}
  else{
    const expected=provider==='stripe-recovery'?['0','--run-provider']:provider==='openai'?['--run-provider']:provider==='stripe'&&/^\d+$/.test(rest[0]??'')?[rest[0],'--run-provider']:[];
    if(!first||!second||!expected.length||(provider==='stripe'&&!Number.isSafeInteger(Number(rest[0])))||JSON.stringify(rest)!==JSON.stringify(expected))throw Error(usage);
    const status=providerConfiguration();
    const selected=provider==='openai'?status.providers.assistedDesign:status.providers.billing;
    if(selected.status!=='configured-not-verified')throw Error('Configure '+selected.requiredEnvironment.join(', ')+' on the server before running provider checks');
    let report;
    if(provider==='openai'){
      const projectText=await readProviderFile(first,MAX_PROJECT_BYTES,'Project');
      report=await checkOpenAIWorkflow(parseProjectJson(projectText),second,{apiKey:process.env.TERRATEC_OPENAI_API_KEY,model:process.env.TERRATEC_OPENAI_MODEL});
    }else{
      if(!process.env.TERRATEC_DATA_DIR)throw Error('Set TERRATEC_DATA_DIR for Stripe handoff persistence');
      const [packet,mapping]=await Promise.all([readProviderFile(first,MAX_BILLING_IMPORT_BYTES,'Billing packet'),readProviderFile(second,16384,'Stripe mapping')]);
      const plan=await planStripeDraft(packet,JSON.parse(mapping));
      const receiver=await connectStripeSandbox({secretKey:process.env.TERRATEC_STRIPE_TEST_KEY,accountId:plan.accountId});
      const check=provider==='stripe-recovery'?checkStripeRecovery:checkStripeReplay;
      report=await check(plan,{dataDir:process.env.TERRATEC_DATA_DIR,receiver,expectedRevision:Number(rest[0])});
    }
    console.log(JSON.stringify(report,null,2));
  }
}catch(error){console.error(error.message);process.exitCode=1;}
