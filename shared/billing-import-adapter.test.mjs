import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {createJobManifest} from './job-manifest.mjs';import {validateProject} from './project.mjs';import {quoteCosting} from './quote.mjs';import * as D from './furniture-design-edit.mjs';import {placedDesignItem} from './design-placement.mjs';
import {exportBillingImport,verifyBillingImport,importBillingPacket,verifyBillingImportReceipt,MAX_BILLING_IMPORT_BYTES,MAX_BILLING_RECEIPT_BYTES} from './billing-import-adapter.mjs';
const pricing={currency:'EUR',sheetRates:{oak:10001,birch:20000,white:30000},handleUnitCents:251,labourHourlyCents:6011,labourMinutesPerPanel:7,markupBps:1250},quoteId='00000000-0000-4000-8000-000000000002',stamp='2026-11-02T10:00:00.000Z';
async function context(){const source=validateProject({schemaVersion:1,units:'m',name:'Import source',room:{width:6,depth:4,height:3,furniture:[{id:'cabinet',name:'Cabinet',type:'cabinet',width:.9,height:1.2,depth:.5,thickness:.018,shelves:1,x:0,z:0,rotation:0}]}});source.room.furniture=[{id:'cabinet',name:'Cabinet',type:'cabinet',width:.9,height:1.2,depth:.5,thickness:.018,shelves:1,x:0,z:0,rotation:0}];const manifest=await createJobManifest(source,'2026-11-01T10:00:00Z'),quote={id:quoteId,createdAt:'2026-11-01T11:00:00Z',details:{customer:'Customer',reference:'Q-1'},costing:quoteCosting(manifest,1,pricing),lifecycle:{status:'accepted',events:[{number:1,status:'sent',actor:'M',note:'Sent',at:'2026-11-01T12:00:00Z'},{number:2,status:'accepted',actor:'M',note:'Accepted',at:'2026-11-01T13:00:00Z'}]}};return {jobId:'00000000-0000-4000-8000-000000000001',jobName:'Kitchen',updatedAt:'2026-11-01T14:00:00Z',revision:{number:1,manifest,quotes:[quote]},quote};}
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
function rehash(file,key){const {[key]:old,...payload}=file;return JSON.stringify({...payload,[key]:createHash('sha256').update(JSON.stringify(canonical(payload))).digest('hex')});}
test('reference import preserves exact amounts/source and returns a verifiable packet-bound receipt without mutating inputs',async()=>{const c=await context(),before=structuredClone(c),text=await exportBillingImport(c,stamp),packet=await verifyBillingImport(text),result=await importBillingPacket(text);assert.equal(result.document.netCents,c.quote.costing.totalCents);assert.equal(result.document.lines.reduce((n,l)=>n+l.amountCents,0),result.document.netCents);assert.equal(result.document.invoiceNumber,null);assert.equal(result.document.tax.amountCents,null);assert.equal(result.receipt.status,'imported');assert.equal(result.receipt.source.jobId,c.jobId);assert.equal(result.receipt.packetSha256,packet.packetSha256);assert.equal((await verifyBillingImportReceipt(text,JSON.stringify(result.receipt))).status,'consistent');assert.deepEqual(c,before);});
test('quote-key deduplication survives re-export timestamps and restored job IDs, while changed quote amounts conflict',async()=>{const c=await context(),text=await exportBillingImport(c,stamp),first=await importBillingPacket(text),before=structuredClone(first.ledger);c.jobId='00000000-0000-4000-8000-000000000099';c.jobName='Restored kitchen';const nextText=await exportBillingImport(c,'2026-11-03T10:00:00Z'),duplicate=await importBillingPacket(nextText,first.ledger);assert.equal(duplicate.receipt.status,'duplicate');assert.equal(duplicate.ledger.length,1);assert.equal(duplicate.receipt.documentSha256,first.receipt.documentSha256);assert.equal((await verifyBillingImportReceipt(nextText,JSON.stringify(duplicate.receipt))).importStatus,'duplicate');await assert.rejects(()=>verifyBillingImportReceipt(nextText,JSON.stringify(first.receipt)),/match/);c.quote.costing=quoteCosting(c.revision.manifest,1,{...pricing,handleUnitCents:999});await assert.rejects(async()=>importBillingPacket(await exportBillingImport(c,stamp),first.ledger),/conflicts/);assert.deepEqual(first.ledger,before);});
test('unaccepted or unsaved quotes cannot become import packets; forged exchange amounts fail even with a recomputed checksum',async()=>{const c=await context();c.quote.lifecycle={status:'sent',events:c.quote.lifecycle.events.slice(0,1)};await assert.rejects(()=>exportBillingImport(c,stamp),/accepted/);const other=await context();other.revision.quotes=[];await assert.rejects(()=>exportBillingImport(other,stamp),/saved snapshot/);const text=await exportBillingImport(await context(),stamp);let file=JSON.parse(text);file.exchange.netCents++;await assert.rejects(()=>verifyBillingImport(JSON.stringify(file)),/checksum/);await assert.rejects(()=>verifyBillingImport(rehash(file,'packetSha256')),/replay/);file=JSON.parse(text);file.context.revision.manifest.source.name='Tampered';await assert.rejects(()=>verifyBillingImport(rehash(file,'packetSha256')),/integrity/);});
test('receipt checks reject altered hashes, unrelated targets and rehashed false receipt data',async()=>{const text=await exportBillingImport(await context(),stamp),{receipt}=await importBillingPacket(text);let r=structuredClone(receipt);r.documentSha256='0'.repeat(64);await assert.rejects(()=>verifyBillingImportReceipt(text,JSON.stringify(r)),/checksum/);await assert.rejects(()=>verifyBillingImportReceipt(text,rehash(r,'receiptSha256')),/match/);r=structuredClone(receipt);r.target='external-provider';await assert.rejects(()=>verifyBillingImportReceipt(text,rehash(r,'receiptSha256')),/match/);});
test('input versions, fields, sizes and reference-ledger integrity are bounded',async()=>{const text=await exportBillingImport(await context(),stamp);for(const t of ['{','null','[]',' '.repeat(MAX_BILLING_IMPORT_BYTES+1)])await assert.rejects(()=>verifyBillingImport(t));for(const mutate of [f=>f.version=2,f=>f.target='unknown',f=>f.extra=1,f=>delete f.context]){const f=JSON.parse(text);mutate(f);await assert.rejects(()=>verifyBillingImport(JSON.stringify(f)));}await assert.rejects(()=>importBillingPacket(text,Array(101).fill({})),/100/);const first=await importBillingPacket(text);first.ledger[0].document.netCents++;await assert.rejects(()=>importBillingPacket(text,first.ledger),/ledger integrity/);await assert.rejects(()=>verifyBillingImportReceipt(text,' '.repeat(MAX_BILLING_RECEIPT_BYTES+1)),/exceeds/);});
test('fractional per-metre profile pricing imports its saved integer amount without recomputation drift',async()=>{const c=await context();let n=0,d=D.createDesign({id:'rod',name:'Rod',makeId:()=> 'r'+(++n)});({design:d}=D.addPart(d,'cylinder',{makeId:()=> 'r'+(++n),overrides:{axis:'x',diameter:20,length:701,x:0,y:0,z:0,material:'steel'}}));const source=c.revision.manifest.source,manifest=await createJobManifest({...source,schemaVersion:7,furnitureDesigns:[d],room:{...source.room,furniture:[...source.room.furniture,placedDesignItem(d,{id:'rod-placed',x:1,z:1})]}},c.revision.manifest.generatedAt);c.revision.manifest=manifest;c.quote.costing=quoteCosting(manifest,1,{...pricing,profileRates:Object.fromEntries(manifest.profiles.map(p=>[p.key,101]))});const {document}=await importBillingPacket(await exportBillingImport(c,stamp)),line=document.lines.find(l=>l.category==='profile');assert.equal(line.quantity,701);assert.equal(line.ratePerUnits,1000);assert.equal(line.amountCents,71);});

test('Stripe draft plan maps the saved customer and exact line amounts with stable operation keys', async () => {
  const {planStripeDraft} = await import('../server/stripe-draft-plan.mjs');
  const c = await context();
  c.quote.details.customerId = '00000000-0000-4000-8000-000000000033';
  const mapping = {
    accountId: 'acct_testA',
    localCustomerId: c.quote.details.customerId,
    stripeCustomerId: 'cus_testA',
    tax: {mode: 'exclusive', rateId: 'txr_testA', expectedCents: 150}
  };
  const text = await exportBillingImport(c, stamp);
  const packet = await verifyBillingImport(text);
  const plan = await planStripeDraft(text, mapping);
  assert.equal(plan.invoice.params.auto_advance, false);
  assert.equal(plan.invoice.params.pending_invoice_items_behavior, 'exclude');
  assert.equal(plan.invoice.params.customer, mapping.stripeCustomerId);
  assert.deepEqual(plan.expected, {
    netCents: packet.exchange.netCents,
    taxCents: 150,
    totalCents: packet.exchange.netCents + 150,
    currency: 'eur'
  });
  assert.deepEqual(plan.items.map(item => item.params.amount), packet.exchange.lines.map(line => line.amountCents));
  assert.ok(plan.items.every(item => item.params.tax_rates[0] === 'txr_testA'));
  assert.equal(new Set(plan.items.map(item => item.idempotencyKey)).size, plan.items.length);
  const reexport = await planStripeDraft(await exportBillingImport(c, '2026-11-03T10:00:00Z'), mapping);
  assert.notEqual(reexport.packetSha256, plan.packetSha256);
  assert.equal(reexport.fingerprint, plan.fingerprint);
  assert.deepEqual(reexport.items, plan.items);
  const otherAccount = await planStripeDraft(text, {...mapping, accountId: 'acct_testB'});
  assert.notEqual(otherAccount.invoice.idempotencyKey, plan.invoice.idempotencyKey);
  const noTax = await planStripeDraft(text, {...mapping, tax: {mode: 'none'}});
  assert.equal(noTax.expected.taxCents, 0);
  assert.ok(noTax.items.every(item => !Object.hasOwn(item.params, 'tax_rates')));
  await assert.rejects(() => planStripeDraft(text, {...mapping, localCustomerId: 'other'}), /customer/);
  await assert.rejects(() => planStripeDraft(text, {...mapping, tax: undefined}), /tax mapping/);
  const corrupt = JSON.parse(text);
  corrupt.exchange.lines[0].amountCents++;
  await assert.rejects(() => planStripeDraft(JSON.stringify(corrupt), mapping), /checksum/);
});

test('Stripe sandbox CLI recovers lost draft and item responses across processes without duplicate writes', async t => {
  const {mkdtemp, readFile, readdir, rm, writeFile} = await import('node:fs/promises');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const {fileURLToPath} = await import('node:url');
  const {execFile} = await import('node:child_process');
  const {promisify} = await import('node:util');
  const dir = await mkdtemp(join(tmpdir(), 'terratec-stripe-cli-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const cli = fileURLToPath(new URL('../scripts/stripe-sandbox-draft.mjs', import.meta.url));
  const packet = join(dir, 'packet.json');
  const mapping = join(dir, 'mapping.json');
  const preload = join(dir, 'mock.mjs');
  const stateFile = join(dir, 'remote.json');
  const c = await context();
  c.quote.details.customerId = '00000000-0000-4000-8000-000000000033';
  await writeFile(packet, await exportBillingImport(c, stamp));
  await writeFile(mapping, JSON.stringify({
    localCustomerId: c.quote.details.customerId, stripeCustomerId: 'cus_Fixture',
    accountId: 'acct_Fixture', tax: {mode: 'none'}
  }));
  await writeFile(preload, `
    import assert from 'node:assert/strict';
    import {readFile, writeFile} from 'node:fs/promises';
    const file = process.env.STRIPE_FIXTURE_STATE;
    globalThis.fetch = async (url, options) => {
      assert.equal(url.origin, 'https://api.stripe.com');
      assert.equal(options.headers.Authorization, 'Bearer sk_test_Fixture');
      if (url.pathname === '/v1/account') return Response.json({object:'account', id:'acct_Fixture'});
      const state = JSON.parse(await readFile(file, 'utf8'));
      const form = options.body;
      const metadata = key => form.get('metadata[' + key + ']');
      let result;
      if (options.method === 'POST' && url.pathname === '/v1/invoices') {
        assert.equal(state.invoice, null);
        assert.equal(form.get('auto_advance'), 'false');
        assert.equal(form.get('pending_invoice_items_behavior'), 'exclude');
        result = state.invoice = {object:'invoice', id:'in_Fixture', status:'draft',
          auto_advance:false, livemode:false, customer:form.get('customer'), currency:form.get('currency'),
          metadata:{terratec_quote_key:metadata('terratec_quote_key')}};
      } else if (options.method === 'POST' && url.pathname === '/v1/invoiceitems') {
        assert.equal(form.get('invoice'), state.invoice.id);
        const line = metadata('terratec_line');
        assert.ok(!state.items.some(item => item.metadata.terratec_line === line));
        result = {object:'invoiceitem', id:'ii_' + line, invoice:state.invoice.id,
          customer:form.get('customer'), currency:form.get('currency'), livemode:false,
          amount:Number(form.get('amount')), metadata:{...state.invoice.metadata, terratec_line:line}};
        state.items.push(result);
      } else if (url.pathname === '/v1/invoices') {
        return Response.json({object:'list', data:[state.invoice], has_more:false});
      } else if (url.pathname === '/v1/invoices/in_Fixture') {
        const total = state.items.reduce((sum, item) => sum + item.amount, 0);
        return Response.json({...state.invoice, subtotal_excluding_tax:total, total, total_tax_amounts:[]});
      } else if (url.pathname === '/v1/invoiceitems') {
        return Response.json({object:'list', data:state.items, has_more:false});
      } else {
        assert.fail('Unexpected Stripe operation');
      }
      state.posts++;
      await writeFile(file, JSON.stringify(state));
      if (state.posts <= 2) throw Error('Simulated response lost after write');
      return Response.json(result);
    };
  `);
  const dataDir = join(dir, 'data');
  const {NODE_OPTIONS: ignoredNodeOptions, TERRATEC_STRIPE_TEST_KEY: ignoredKey, ...env} = process.env;
  const run = (args, submit = false) => promisify(execFile)(process.execPath, [
    ...(submit ? ['--import', preload] : []), cli, packet, mapping, ...args
  ], {env: {...env, TERRATEC_DATA_DIR: dataDir,
    ...(submit && {TERRATEC_STRIPE_TEST_KEY: 'sk_test_Fixture', STRIPE_FIXTURE_STATE: stateFile})
  }});

  const preview = JSON.parse((await run([])).stdout);
  assert.equal(preview.record.revision, 0);
  assert.equal(preview.expected.netCents, c.quote.costing.totalCents);
  await assert.rejects(() => run(['--submit', '0']), /sandbox secret key/);
  await assert.rejects(() => readdir(dataDir), {code: 'ENOENT'});

  await writeFile(stateFile, JSON.stringify({invoice: null, items: [], posts: 0}));
  await assert.rejects(() => run(['--submit', '0'], true), error => /Stripe sandbox request failed/.test(error.message) && !error.message.includes('response lost after write'));
  const afterInvoice = JSON.parse((await run([])).stdout);
  assert.equal(afterInvoice.record.pendingOperation, 'invoice');
  assert.equal(afterInvoice.record.invoiceId, null);
  await assert.rejects(() => run(['--submit', '0'], true), /Reload before retrying/);
  await assert.rejects(() => run(['--submit', String(afterInvoice.record.revision)], true), error => /Stripe sandbox request failed/.test(error.message) && !error.message.includes('response lost after write'));
  const afterItem = JSON.parse((await run([])).stdout);
  assert.equal(afterItem.record.pendingOperation, 'item:1');
  assert.equal(afterItem.record.invoiceId, 'in_Fixture');
  assert.deepEqual(afterItem.record.itemIds, []);
  const submitted = JSON.parse((await run(['--submit', String(afterItem.record.revision)], true)).stdout);
  assert.equal(submitted.record.complete, true);
  assert.equal(submitted.record.invoiceId, 'in_Fixture');
  assert.deepEqual(submitted.expected, preview.expected);

  const state = await readFile(stateFile, 'utf8');
  assert.equal(JSON.parse(state).posts, submitted.record.itemIds.length + 1);
  const repeated = JSON.parse((await run(['--submit', String(submitted.record.revision)], true)).stdout);
  assert.deepEqual(repeated, submitted);
  assert.equal(await readFile(stateFile, 'utf8'), state);
});
