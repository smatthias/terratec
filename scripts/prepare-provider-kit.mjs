import {randomUUID} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateProject} from '../shared/project.mjs';
import {createJobManifest} from '../shared/job-manifest.mjs';
import {quoteCosting,validateQuoteDetails} from '../shared/quote.mjs';
import {nextQuoteLifecycle} from '../shared/quote-lifecycle.mjs';
import {exportBillingImport,verifyBillingImport} from '../shared/billing-import-adapter.mjs';
import {providerConfiguration} from '../server/provider-configuration.mjs';

const json=value=>JSON.stringify(value,null,2)+'\n';
const instruction='Move the north wall outward by 25 cm';

export async function buildProviderKit({at=new Date().toISOString(),env=process.env}={}){
  if(typeof at!=='string'||!Number.isFinite(Date.parse(at)))throw Error('Invalid preparation timestamp');
  const base=validateProject({schemaVersion:1,units:'m',name:'SYNTHETIC provider acceptance source',room:{width:6,depth:4,height:3}});
  const source=validateProject({...base,room:{...base.room,furniture:[{id:'synthetic-cabinet',type:'cabinet',
    name:'SYNTHETIC cabinet',x:0,z:0,rotation:0,width:1,height:1.6,depth:0.5,thickness:0.018,shelves:2,material:'birch'}]}});
  const manifest=await createJobManifest(source,at);
  if(manifest.validation.status==='blocked'||!manifest.summary.panels)throw Error('Synthetic source cannot produce a billable job');
  const customerId=randomUUID(),files=new Map(),packets=[];
  for(const purpose of ['replay','recovery']){
    const quote={id:randomUUID(),createdAt:at,details:validateQuoteDetails({customerId,
      customer:'SYNTHETIC sandbox customer',customerContact:'synthetic@example.invalid',
      reference:'SYNTHETIC-'+purpose,notes:'Fixture only; no real customer acceptance'}),
      costing:quoteCosting(manifest,1,{currency:'EUR',sheetRates:{oak:10500,birch:8300,white:6400},
        handleUnitCents:350,labourHourlyCents:5200,labourMinutesPerPanel:8,markupBps:2200})};
    for(const [index,status] of ['sent','accepted'].entries())quote.lifecycle=nextQuoteLifecycle(quote,
      {status,expectedEvent:index,actor:'Synthetic preparation',note:'Fixture event; not real customer acceptance'},at);
    const revision={number:1,manifest,quotes:[quote]},jobId=randomUUID();
    const packet=await exportBillingImport({jobId,jobName:'SYNTHETIC provider '+purpose,updatedAt:at,revision,quote},at);
    const verified=await verifyBillingImport(packet);
    const filename='stripe-'+purpose+'.packet.json';files.set(filename,packet);
    packets.push({purpose,file:filename,jobId,quoteId:quote.id,exportKey:verified.exchange.exportKey,
      netCents:verified.exchange.netCents,currency:verified.exchange.currency});
  }
  files.set('source.json',json(source));
  files.set('openai-instruction.txt',instruction+'\n');
  files.set('stripe-mapping.template.json',json({accountId:null,localCustomerId:customerId,stripeCustomerId:null,
    tax:{mode:null,rateId:null,expectedCents:null}}));
  const preparation={format:'terratec-provider-preparation',version:1,synthetic:true,createdAt:at,
    networkRequestsMade:false,providerRunsExecuted:false,acceptanceComplete:false,
    syntheticAcceptanceEvents:true,customerId,packets,configuration:providerConfiguration(env),
    requiredOperatorInputs:['Sandbox account and customer mapping','Explicit test tax mode and expected tax',
      'Private provider credentials and model','Persistent handoff directory','Editor review and application receipt'],
    remainingStages:['R08','R09']};
  files.set('preparation.json',json(preparation));
  files.set('README.md',`# Synthetic provider acceptance kit

This kit contains generated test inputs only. No provider request has been made.
Quote lifecycle events are synthetic fixtures, not real customer acceptance.
R08 and R09 remain open. No credential is stored in this kit.

Keep this directory private. Never reuse a packet as a fresh recovery experiment
after it has reached Stripe; preserve its handoff record and reconcile it instead.
Each new kit has fresh job and quote identities, and replay and recovery packets
have different export keys. Both map the same local synthetic customer.

## Configure privately

From the source checkout, use your private process environment or Node's
--env-file option as described in docs/PROVIDERS.md. Required variables:
TERRATEC_STRIPE_TEST_KEY, TERRATEC_OPENAI_API_KEY, TERRATEC_OPENAI_MODEL,
and TERRATEC_DATA_DIR for persistent Stripe handoff records. Do not put keys here.

Copy stripe-mapping.template.json to stripe-mapping.json and enter the actual
sandbox accountId and stripeCustomerId. Keep localCustomerId unchanged. Choose
tax.mode explicitly: none, or exclusive with rateId and expectedCents. Null
placeholders intentionally fail the existing draft planner. No real identifiers
or tax decision have been inferred.

## Stripe replay and recovery

Run the commands from the source checkout, replacing KIT with this directory.
The preview below is local. Inspect its revision before running a provider check.

    node scripts/stripe-sandbox-draft.mjs KIT/stripe-replay.packet.json KIT/stripe-mapping.json

The following command creates/reconciles sandbox drafts and checks completed
replay. Replace EXPECTED_REVISION with the revision from the preview.

    node scripts/check-provider-workflow.mjs stripe KIT/stripe-replay.packet.json KIT/stripe-mapping.json EXPECTED_REVISION --run-provider

Preview the separate recovery packet first and require revision 0. Check it is
unused remotely. The recovery command deliberately loses one invoice response
and verifies persisted recovery to that same invoice. It is not a process crash.

    node scripts/stripe-sandbox-draft.mjs KIT/stripe-recovery.packet.json KIT/stripe-mapping.json
    node scripts/check-provider-workflow.mjs stripe-recovery KIT/stripe-recovery.packet.json KIT/stripe-mapping.json 0 --run-provider

Retain the reports privately and review draft identity, amounts, test mode and
absence of duplicate creation in Stripe. These commands do not finalize or send
invoices. If a write is uncertain, preserve the data directory and reconcile;
do not reset by deleting the handoff record. Provider checks are local observations.

## OpenAI proposal and reviewed application

The next command is a chargeable API request. RUN_DIR must be a new private
directory. It retains the exact proposal and check report for editor review.

    node scripts/check-provider-workflow.mjs openai KIT/source.json "${instruction}" --save-run RUN_DIR --run-provider

Open the exact source.json project in TerraTec, review RUN_DIR/proposal.json,
load its reviewed commands, preview and explicitly apply only if appropriate.
Export the result as result.json and the application receipt as receipt.json
before further edits. Then run the offline consistency check:

    node scripts/check-provider-workflow.mjs openai-receipt KIT/source.json RESULT.json RECEIPT.json RUN_DIR

Retain the source, exact proposal, provider report, result, receipt and operator
observations together. File consistency does not prove provider provenance or
operator acceptance. See docs/PROVIDERS.md for the full acceptance requirements.
`);
  return {files,preparation};
}

export async function writeProviderKit(destination,options){
  const kit=await buildProviderKit(options);
  const directory=resolve(destination);
  await mkdir(directory,{mode:0o700});
  // Never reuse a directory or overwrite even one file in a partial kit.
  for(const [name,bytes] of kit.files)await writeFile(join(directory,name),bytes,{mode:0o600,flag:'wx'});
  return {directory,files:[...kit.files.keys()],synthetic:true,networkRequestsMade:false,acceptanceComplete:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    if(args.length!==3||args[0]!=='--out'||!args[1]||args[1].startsWith('-')||args[2]!=='--synthetic')
      throw Error('Usage: node scripts/prepare-provider-kit.mjs --out NEW_PRIVATE_DIRECTORY --synthetic');
    console.log(json(await writeProviderKit(args[1])));
  }catch(error){console.error(error.code==='EEXIST'?'Preparation directory already exists; choose a fresh directory.':error.message);process.exitCode=1;}
}
