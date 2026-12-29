import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeProviderKit} from '../scripts/prepare-provider-kit.mjs';
import {providerKitPreflight} from '../scripts/provider-kit-preflight.mjs';

async function setup(t){
  const root=await mkdtemp(join(tmpdir(),'tt-preflight-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const directory=join(root,'kit');await writeProviderKit(directory,{env:{}});
  return directory;
}
async function mapping(directory){
  const value=JSON.parse(await readFile(join(directory,'stripe-mapping.template.json'),'utf8'));
  value.accountId='acct_PrivateFixture';value.stripeCustomerId='cus_PrivateFixture';value.tax={mode:'none'};
  await writeFile(join(directory,'stripe-mapping.json'),JSON.stringify(value));
}
const configured={TERRATEC_STRIPE_TEST_KEY:'sk_test_PrivateSentinel',TERRATEC_OPENAI_API_KEY:'PrivateOpenAISentinel',
  TERRATEC_OPENAI_MODEL:'fixture-model',TERRATEC_DATA_DIR:'/private/fixture-handoffs'};

test('fresh kits pass input checks but missing operator configuration remains pending',async t=>{
  const directory=await setup(t),savedFetch=globalThis.fetch;
  globalThis.fetch=()=>{throw Error('Offline preflight must not use a provider');};
  try{
    const report=await providerKitPreflight(directory,{env:{}});
    assert.equal(report.inputsValid,true);
    assert.equal(report.configurationComplete,false);
    assert.equal(report.readyForOperatorReview,false);
    assert.equal(report.networkRequestsMade,false);
    assert.equal(report.acceptanceComplete,false);
    assert.equal(report.checks.filter(c=>c.status==='passed').length,4);
    assert.equal(report.checks.filter(c=>c.status==='pending').length,4);
  }finally{globalThis.fetch=savedFetch;}
});

test('configured input consistency is read-only and reports contain no private values',async t=>{
  const directory=await setup(t);await mapping(directory);
  const snapshot=async()=>Promise.all((await readdir(directory)).sort().map(async name=>[name,await readFile(join(directory,name),'utf8')]));
  const before=await snapshot(),report=await providerKitPreflight(directory,{env:configured});
  assert.equal(report.readyForOperatorReview,true);
  assert.ok(report.checks.every(c=>c.status==='passed'));
  assert.equal(report.providerAcceptanceVerified,false);
  const output=JSON.stringify(report);
  for(const secret of [...Object.values(configured),'acct_PrivateFixture','cus_PrivateFixture'])assert.equal(output.includes(secret),false);
  assert.deepEqual(await snapshot(),before);
});

test('changed source and packet metadata are rejected independently of configured credentials',async t=>{
  const directory=await setup(t);await mapping(directory);
  const path=join(directory,'source.json'),source=JSON.parse(await readFile(path,'utf8'));
  source.name='Altered source';await writeFile(path,JSON.stringify(source));
  const changed=await providerKitPreflight(directory,{env:configured});
  assert.equal(changed.inputsValid,false);
  assert.equal(changed.readyForOperatorReview,false);
  assert.equal(changed.checks.find(c=>c.name==='Billing packet identities and source agreement').status,'failed');
  const oversized='x'.repeat(65537);await writeFile(path,oversized);
  const bounded=await providerKitPreflight(directory,{env:configured});
  assert.equal(bounded.checks.find(c=>c.name==='Source project').status,'failed');
  assert.equal(JSON.stringify(bounded).includes(oversized),false);
});

test('wrong customer mappings fail and copying a null template stays pending',async t=>{
  const directory=await setup(t),file=join(directory,'stripe-mapping.json');
  await writeFile(file,await readFile(join(directory,'stripe-mapping.template.json')));
  const pending=await providerKitPreflight(directory,{env:configured});
  assert.equal(pending.checks.find(c=>c.name==='Explicit sandbox customer and tax mapping').status,'pending');
  await mapping(directory);
  const value=JSON.parse(await readFile(file,'utf8'));value.localCustomerId='00000000-0000-4000-8000-000000000001';
  await writeFile(file,JSON.stringify(value));
  const failed=await providerKitPreflight(directory,{env:configured});
  assert.equal(failed.readyForOperatorReview,false);
  assert.equal(failed.checks.find(c=>c.name==='Explicit sandbox customer and tax mapping').status,'failed');
});

test('CLI reports pending by default and strict mode exits nonzero',async t=>{
  const directory=await setup(t),cli=fileURLToPath(new URL('../scripts/provider-kit-preflight.mjs',import.meta.url));
  const env={...process.env,TERRATEC_STRIPE_TEST_KEY:'',TERRATEC_OPENAI_API_KEY:'',TERRATEC_OPENAI_MODEL:'',TERRATEC_DATA_DIR:''};
  const report=JSON.parse(execFileSync(process.execPath,[cli,directory],{env,encoding:'utf8'}));
  assert.equal(report.readyForOperatorReview,false);
  const strict=spawnSync(process.execPath,[cli,directory,'--require-ready'],{env,encoding:'utf8'});
  assert.equal(strict.status,1);
  assert.equal(JSON.parse(strict.stdout).inputsValid,true);
  assert.equal(strict.stderr,'');
});
