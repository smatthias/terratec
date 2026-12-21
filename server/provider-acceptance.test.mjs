import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {spawnSync} from 'node:child_process';
import {checkOpenAIWorkflow,checkStripeReplay,checkStripeRecovery} from './provider-acceptance.mjs';import {readProviderFile} from './read-provider-file.mjs';
const source=()=>({schemaVersion:1,units:'m',name:'Private name',room:{width:6,depth:4,height:3}});
const config={apiKey:'SecretFixture',model:'fixture-model',fetchImpl:async()=>Response.json({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify({wall:'north',distance:.25,reason:'More space'})}]}]})};
test('OpenAI check rehearses review, staleness and history without claiming editor acceptance',async()=>{const p=source(),before=structuredClone(p),report=await checkOpenAIWorkflow(p,'Move north',config);assert.deepEqual(p,before);assert.equal(report.status,'passed');assert.equal(report.acceptanceComplete,false);assert.equal(report.detachedUndoRedo,true);assert.equal(report.staleSourceRejected,true);assert.equal(report.commandCount,1);assert.ok(!JSON.stringify(report).includes('SecretFixture'));await assert.rejects(()=>checkOpenAIWorkflow(p,'Move north',{...config,fetchImpl:async()=>Response.json({status:'incomplete',output:[]})}),/did not complete/);});
function stripeFixture(){const plan={accountId:'acct_Fixture',exportKey:'quote-fixture',fingerprint:'fixture',packetSha256:'packet',invoice:{params:{customer:'cus_Fixture',currency:'eur'}},items:[{params:{customer:'cus_Fixture',amount:125,metadata:{terratec_line:'1'}}}],expected:{currency:'eur',netCents:125,taxCents:0,totalCents:125}};let writes=0,invoice;const base={livemode:false,status:'draft',autoAdvance:false,customer:'cus_Fixture',currency:'eur',quoteKey:plan.exportKey};const receiver={accountId:plan.accountId,livemode:false,async createInvoice(){writes++;return invoice={...base,id:'in_Fixture'};},async createItem(){writes++;return {...base,id:'ii_Fixture',invoice:'in_Fixture',amount:125,line:'1'};},async find(){return invoice;},async getInvoice(){return {...base,id:'in_Fixture',subtotal:125,tax:0,total:125,itemIds:['ii_Fixture']};}};return {plan,receiver,writes:()=>writes};}
test('Stripe check persists, rechecks remote totals and replays without new creations',async t=>{const dir=await mkdtemp(join(tmpdir(),'provider-check-'));t.after(()=>rm(dir,{recursive:true,force:true}));const f=stripeFixture(),options={dataDir:dir,receiver:f.receiver,expectedRevision:0},report=await checkStripeReplay(f.plan,options);assert.equal(report.replayCreateCalls,0);assert.equal(report.acceptanceComplete,false);assert.equal(f.writes(),2);await checkStripeReplay(f.plan,{...options,expectedRevision:report.revision});assert.equal(f.writes(),2);await assert.rejects(()=>checkStripeReplay(f.plan,options),/Reload before retrying/);await assert.rejects(()=>checkStripeReplay(f.plan,{...options,receiver:{...f.receiver,accountId:'acct_Other'},expectedRevision:report.revision}),/must match/);const get=f.receiver.getInvoice;f.receiver.getInvoice=async()=>({...await get(),total:126});await assert.rejects(()=>checkStripeReplay(f.plan,{...options,expectedRevision:report.revision}),/no longer matches/);});
test('CLI requires explicit provider execution and configuration before opening input files',()=>{const cli='scripts/check-provider-workflow.mjs',env={...process.env,TERRATEC_OPENAI_API_KEY:'',TERRATEC_OPENAI_MODEL:'',TERRATEC_STRIPE_TEST_KEY:''},run=args=>spawnSync(process.execPath,[cli,...args],{env,encoding:'utf8'});assert.equal(run(['--help']).status,0);for(const args of [['openai','missing.json','Move'],['stripe','missing.json','mapping.json','0'],['stripe','missing.json','mapping.json','99999999999999999999','--run-provider']]){const r=run(args);assert.equal(r.status,1);assert.equal(r.stdout,'');assert.match(r.stderr,/--run-provider/);}const r=run(['openai','missing.json','Move','--run-provider']);assert.equal(r.status,1);assert.match(r.stderr,/Configure TERRATEC_OPENAI/);assert.ok(!r.stderr.includes('ENOENT'));});
test('input reader rejects oversized and non-regular input before reading it',async t=>{const dir=await mkdtemp(join(tmpdir(),'provider-input-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'source.json');await writeFile(file,'1234');assert.equal(await readProviderFile(file,4,'Fixture'),'1234');await assert.rejects(()=>readProviderFile(file,3,'Fixture'),/size limit/);await assert.rejects(()=>readProviderFile(dir,10,'Fixture'),/regular file/);assert.equal(await readFile(file,'utf8'),'1234');});
test('operator CLI produces bounded evidence from an injected provider and never edits the input',async t=>{const dir=await mkdtemp(join(tmpdir(),'provider-cli-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'project.json'),mock=join(dir,'provider.mjs'),original=JSON.stringify(source());await writeFile(file,original);await writeFile(mock,`globalThis.fetch=async(_,options)=>{const instruction=JSON.parse(JSON.parse(options.body).input).instruction;return Response.json({status:'completed',output:[{type:'message',role:'assistant',content:instruction==='Decline'?[{type:'refusal',refusal:'fixture'}]:[{type:'output_text',text:JSON.stringify({wall:'north',distance:.25,reason:'Space'})}]}]});};`);const run=instruction=>spawnSync(process.execPath,['--import',mock,'scripts/check-provider-workflow.mjs','openai',file,instruction,'--run-provider'],{encoding:'utf8',env:{...process.env,NODE_OPTIONS:'',TERRATEC_OPENAI_API_KEY:'FixturePrivateKey',TERRATEC_OPENAI_MODEL:'fixture-model'}});const r=run('Move north');assert.equal(r.status,0,r.stderr);const report=JSON.parse(r.stdout);assert.equal(report.status,'passed');assert.equal(report.acceptanceComplete,false);assert.ok(!r.stdout.includes('FixturePrivateKey'));assert.equal(await readFile(file,'utf8'),original);const refused=run('Decline');assert.equal(refused.status,1);assert.equal(refused.stdout,'');assert.match(refused.stderr,/declined/);assert.equal(await readFile(file,'utf8'),original);});

async function recoveryFixture(t){
  const dataDir=await mkdtemp(join(tmpdir(),'stripe-recovery-'));
  t.after(()=>rm(dataDir,{recursive:true,force:true}));
  const fixture=stripeFixture();
  return {...fixture,options:{dataDir,receiver:fixture.receiver,expectedRevision:0}};
}

test('lost Stripe invoice response recovers the original draft once and rejects reuse',async t=>{
  const {plan,options,writes}=await recoveryFixture(t);
  const report=await checkStripeRecovery(plan,options);
  assert.equal(report.recoveredSameInvoice,true);
  assert.equal(report.invoiceId,'in_Fixture');
  assert.equal(report.pendingRevision,1);
  assert.equal(report.simulatedResponseLoss,true);
  assert.equal(report.acceptanceComplete,false);
  assert.equal(report.replayCreateCalls,0);
  await assert.rejects(checkStripeRecovery(plan,options),/fresh quote/);
  assert.equal(writes(),2);
});

test('recovery refuses a used remote quote, wrong mode or nonzero revision before creating',async t=>{
  const {plan,options,receiver,writes}=await recoveryFixture(t);
  await assert.rejects(checkStripeRecovery(plan,{...options,expectedRevision:1}),/fresh quote/);
  await assert.rejects(checkStripeRecovery(plan,{...options,receiver:{...receiver,livemode:true}}),/must match/);
  receiver.find=async()=>({id:'in_AlreadyExists'});
  await assert.rejects(checkStripeRecovery(plan,options),/unused/);
  assert.equal(writes(),0);
});

test('missing or mismatched lookup preserves the pending invoice for normal reconciliation',async t=>{
  for(const mismatch of [undefined,{id:'in_Other'}]){
    const {plan,options,receiver,writes}=await recoveryFixture(t);
    const find=receiver.find;
    receiver.find=async()=>writes()?mismatch:undefined;
    await assert.rejects(checkStripeRecovery(plan,options),/could not be matched/);
    assert.equal(writes(),1);
    receiver.find=find;
    const report=await checkStripeReplay(plan,{...options,expectedRevision:1});
    assert.equal(report.invoiceId,'in_Fixture');
    assert.equal(writes(),2);
  }
});

test('actual Stripe errors are never treated as simulated interruptions',async t=>{
  const {plan,options,receiver}=await recoveryFixture(t);
  receiver.createInvoice=async()=>{throw Error('real transport failure');};
  await assert.rejects(checkStripeRecovery(plan,options),/real transport failure/);
});

test('recovery CLI requires revision zero, explicit execution and configured credentials',()=>{
  const run=(...args)=>spawnSync(process.execPath,['scripts/check-provider-workflow.mjs',
    'stripe-recovery','missing.json','mapping.json',...args],{encoding:'utf8',
    env:{...process.env,TERRATEC_STRIPE_TEST_KEY:''}});
  for(const args of [['0'],['1','--run-provider'],['0','--run-provider']]){
    const r=run(...args);
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
    assert.match(r.stderr,args.length===2&&args[0]==='0'?/Configure TERRATEC_STRIPE/:/--run-provider/);
  }
});
