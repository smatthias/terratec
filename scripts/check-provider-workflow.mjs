import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {MAX_DESIGN_RECEIPT_BYTES} from '../shared/design-receipt.mjs';
import {MAX_PROPOSAL_ADAPTER_BYTES} from '../shared/proposal-adapter.mjs';
import {readProviderFile} from '../server/read-provider-file.mjs';
import {MAX_BILLING_IMPORT_BYTES} from '../shared/billing-import-adapter.mjs';
import {prepareOpenAIRun,verifyOpenAIApplication,checkStripeReplay,checkStripeRecovery} from '../server/provider-acceptance.mjs';
import {parseProjectJson,MAX_PROJECT_BYTES} from '../shared/project-json.mjs';
import {planStripeDraft} from '../server/stripe-draft-plan.mjs';
import {connectStripeSandbox} from '../server/stripe-sandbox-receiver.mjs';
import {providerConfiguration} from '../server/provider-configuration.mjs';

const usage='node scripts/check-provider-workflow.mjs openai PROJECT.json "INSTRUCTION" [--save-run NEW_DIR] --run-provider | openai-receipt SOURCE.json RESULT.json RECEIPT.json RUN_DIR | stripe PACKET.json MAPPING.json EXPECTED_REVISION --run-provider | stripe-recovery PACKET.json MAPPING.json 0 --run-provider';
try{
  const [provider,first,second,...rest]=process.argv.slice(2);
  if(provider==='--help'){if(first)throw Error(usage);console.log(usage);}
  else if(provider==='openai-receipt'){
    if(!first||!second||rest.length!==2||rest.some(arg=>!arg||arg.startsWith('-')))throw Error(usage);
    const [receiptPath,dir]=rest;
    const [source,result,receipt,adapter,report]=await Promise.all([
      readProviderFile(first,MAX_PROJECT_BYTES,'Source'),
      readProviderFile(second,MAX_PROJECT_BYTES,'Result'),
      readProviderFile(receiptPath,MAX_DESIGN_RECEIPT_BYTES,'Receipt'),
      readProviderFile(join(dir,'proposal.json'),MAX_PROPOSAL_ADAPTER_BYTES,'Proposal'),
      readProviderFile(join(dir,'check.json'),16384,'Provider report')
    ]);
    const verified=await verifyOpenAIApplication(parseProjectJson(source),parseProjectJson(result),
      receipt,adapter,JSON.parse(report));
    console.log(JSON.stringify(verified,null,2));
  }
  else{
    const saveDir=provider==='openai'&&rest[0]==='--save-run'&&rest[1]&&!rest[1].startsWith('-')?rest[1]:null;
    let expected;
    if(provider==='openai')expected=saveDir?['--save-run',saveDir,'--run-provider']:['--run-provider'];
    if(provider==='stripe-recovery')expected=['0','--run-provider'];
    if(provider==='stripe'&&/^\d+$/.test(rest[0]??'')&&Number.isSafeInteger(Number(rest[0])))
      expected=[rest[0],'--run-provider'];
    if(!first||!second||!expected||JSON.stringify(rest)!==JSON.stringify(expected))throw Error(usage);
    const status=providerConfiguration();
    const selected=provider==='openai'?status.providers.assistedDesign:status.providers.billing;
    if(selected.status!=='configured-not-verified')throw Error('Configure '+selected.requiredEnvironment.join(', ')+' on the server before running provider checks');
    let report;
    if(provider==='openai'){
      const projectText=await readProviderFile(first,MAX_PROJECT_BYTES,'Project');
      const source=parseProjectJson(projectText);
      if(saveDir)await mkdir(saveDir,{mode:0o700});
      const run=await prepareOpenAIRun(source,second,{apiKey:process.env.TERRATEC_OPENAI_API_KEY,model:process.env.TERRATEC_OPENAI_MODEL});
      report=run.report;
      if(saveDir){
        const options={mode:0o600,flag:'wx'};
        await writeFile(join(saveDir,'proposal.json'),run.adapter,options);
        await writeFile(join(saveDir,'check.json'),JSON.stringify(report,null,2)+'\n',options);
      }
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
