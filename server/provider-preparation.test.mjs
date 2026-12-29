import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildProviderKit,writeProviderKit} from '../scripts/prepare-provider-kit.mjs';
import {verifyBillingImport} from '../shared/billing-import-adapter.mjs';
import {planStripeDraft} from './stripe-draft-plan.mjs';
import {parseProjectJson} from '../shared/project-json.mjs';

test('offline kit contains verified synthetic packets and never copies provider credentials',async()=>{
  const savedFetch=globalThis.fetch;
  globalThis.fetch=()=>{throw Error('Preparation must not contact a provider');};
  try{
    const secret='SecretSentinelForPreparation';
    const {files,preparation:p}=await buildProviderKit({env:{TERRATEC_OPENAI_API_KEY:secret,
      TERRATEC_OPENAI_MODEL:'fixture-model',TERRATEC_STRIPE_TEST_KEY:'sk_test_'+secret}});
    assert.equal(p.networkRequestsMade,false);
    assert.equal(p.providerRunsExecuted,false);
    assert.equal(p.acceptanceComplete,false);
    assert.equal(p.syntheticAcceptanceEvents,true);
    assert.equal([...files.values()].join('').includes(secret),false);
    const source=parseProjectJson(files.get('source.json'));
    assert.equal(source.room.furniture.length,1);
    const packets=await Promise.all(p.packets.map(item=>verifyBillingImport(files.get(item.file))));
    assert.notEqual(packets[0].exchange.exportKey,packets[1].exchange.exportKey);
    for(const packet of packets){
      assert.deepEqual(packet.context.revision.manifest.source,source);
      assert.equal(packet.exchange.customer.customerId,p.customerId);
      assert.ok(packet.exchange.netCents>0);
      assert.equal(packet.context.quote.lifecycle.status,'accepted');
      assert.match(packet.context.quote.lifecycle.events[1].note,/Fixture/);
    }
  }finally{globalThis.fetch=savedFetch;}
});

test('mapping remains unusable until account, customer and tax are explicitly supplied',async()=>{
  const kit=await buildProviderKit({env:{}}),mapping=JSON.parse(kit.files.get('stripe-mapping.template.json'));
  const packet=kit.files.get('stripe-replay.packet.json');
  assert.equal(mapping.accountId,null);
  assert.equal(mapping.stripeCustomerId,null);
  assert.equal(mapping.tax.mode,null);
  await assert.rejects(()=>planStripeDraft(packet,mapping),/Map the saved quote/);
  const explicit={...mapping,accountId:'acct_Fixture',stripeCustomerId:'cus_Fixture',tax:{mode:'none'}};
  const replay=await planStripeDraft(packet,explicit);
  const recovery=await planStripeDraft(kit.files.get('stripe-recovery.packet.json'),explicit);
  assert.notEqual(replay.invoice.idempotencyKey,recovery.invoice.idempotencyKey);
  assert.equal(replay.expected.taxCents,0);
  assert.equal(replay.expected.totalCents,replay.expected.netCents);
});

test('separate preparations receive fresh identities even with identical timestamps',async()=>{
  const options={at:'2026-12-29T12:00:00Z',env:{}};
  const a=await buildProviderKit(options),b=await buildProviderKit(options);
  const keys=[...a.preparation.packets,...b.preparation.packets].map(p=>p.exportKey);
  assert.equal(new Set(keys).size,4);
  assert.notEqual(a.preparation.customerId,b.preparation.customerId);
});

test('private output is exclusive and existing kit contents are preserved',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'tt-provider-prep-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const output=join(dir,'kit'),receipt=await writeProviderKit(output,{env:{}});
  assert.equal(receipt.files.length,7);
  const before=await readFile(join(output,'preparation.json'),'utf8');
  await assert.rejects(()=>writeProviderKit(output,{env:{}}),{code:'EEXIST'});
  assert.equal(await readFile(join(output,'preparation.json'),'utf8'),before);
  if(process.platform!=='win32'){
    assert.equal((await stat(output)).mode&0o777,0o700);
    for(const file of receipt.files)assert.equal((await stat(join(output,file))).mode&0o777,0o600);
  }
});

test('CLI requires explicit synthetic mode and produces preparation without provider execution',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'tt-provider-cli-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const cli=fileURLToPath(new URL('../scripts/prepare-provider-kit.mjs',import.meta.url)),output=join(dir,'kit');
  assert.throws(()=>execFileSync(process.execPath,[cli,'--out',output],{stdio:'pipe'}),/Command failed/);
  await assert.rejects(()=>stat(output),{code:'ENOENT'});
  const result=JSON.parse(execFileSync(process.execPath,[cli,'--out',output,'--synthetic'],{encoding:'utf8'}));
  assert.equal(result.networkRequestsMade,false);
  assert.equal(result.acceptanceComplete,false);
  assert.equal(result.synthetic,true);
  assert.match(await readFile(join(output,'README.md'),'utf8'),/chargeable API request/);
});
