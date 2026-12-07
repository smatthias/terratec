import assert from 'node:assert/strict';
import {mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {stripeDraftHandoffs} from './stripe-draft-handoff.mjs';

const plan = {
  accountId: 'acct_test', exportKey: 'terratec:quote:test', fingerprint: 'fixture',
  packetSha256: 'packet',
  invoice: {idempotencyKey: 'invoice-key', params: {customer: 'cus_test'}},
  items: [{
    idempotencyKey: 'line-key',
    params: {customer: 'cus_test', amount: 125, metadata: {terratec_line: '1'}}
  }],
  expected: {currency: 'eur', netCents: 125, taxCents: 25, totalCents: 150}
};

test('Stripe handoff reconciles interrupted writes after reload without duplicate creation', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'terratec-stripe-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const store = () => stripeDraftHandoffs(dir);
  const remote = new Map();
  const created = [];
  const invoice = {
    id: 'in_fixture', livemode: false, status: 'draft', customer: 'cus_test',
    currency: 'eur', autoAdvance: false, quoteKey: plan.exportKey
  };
  const item = {
    id: 'ii_fixture', livemode: false, invoice: invoice.id, customer: invoice.customer,
    currency: invoice.currency, quoteKey: plan.exportKey, line: '1', amount: 125
  };
  let lookupAvailable = false;
  let remoteTotal = 151;
  const receiver = {
    accountId: plan.accountId,
    livemode: false,
    async createInvoice(request) {
      created.push(request.idempotencyKey);
      remote.set(request.idempotencyKey, invoice);
      throw Error('Invoice response lost');
    },
    async createItem(request) {
      assert.equal(request.params.invoice, invoice.id);
      created.push(request.idempotencyKey);
      remote.set(request.idempotencyKey, item);
      throw Error('Item response lost');
    },
    async find(_, request) {
      return lookupAvailable ? remote.get(request.idempotencyKey) : undefined;
    },
    async getInvoice(id) {
      assert.equal(id, invoice.id);
      return {...invoice, subtotal: 125, tax: 25, total: remoteTotal, itemIds: [item.id]};
    }
  };

  const start = () => store().handoff(plan, receiver, {expectedRevision: 0});
  const concurrent = await Promise.allSettled([start(), start()]);
  assert.match(concurrent[0].reason.message, /response lost/);
  assert.equal(concurrent[1].reason.status, 409);
  assert.deepEqual(created, ['invoice-key']);
  let record = await store().read(plan);
  assert.equal(record.pendingOperation, 'invoice');
  const retry = () => store().handoff(plan, receiver, {expectedRevision: record.revision});
  await assert.rejects(retry, /unresolved/);
  assert.deepEqual(await store().read(plan), record);

  lookupAvailable = true;
  await assert.rejects(retry, /Item response lost/);
  record = await store().read(plan);
  assert.equal(record.invoiceId, invoice.id);
  assert.equal(record.pendingOperation, 'item:1');
  await assert.rejects(retry, /totals do not reconcile/);
  record = await store().read(plan);
  assert.equal(record.complete, false);
  assert.deepEqual(record.itemIds, [item.id]);

  remoteTotal = 150;
  const complete = await retry();
  assert.equal(complete.complete, true);
  assert.deepEqual(created, ['invoice-key', 'line-key']);
  assert.deepEqual(await store().handoff({...plan, packetSha256: 'reexport'}, receiver, {
    expectedRevision: complete.revision
  }), complete);
  await assert.rejects(() => store().read({...plan, fingerprint: 'conflict'}), {status: 409});

  const dirName = join(dir, 'stripe-draft-handoffs');
  const [filename] = await readdir(dirName);
  const file = join(dirName, filename);
  await writeFile(file, '{broken');
  await assert.rejects(() => store().read(plan), {status: 422});
  assert.equal(await readFile(file, 'utf8'), '{broken');
});

test('Stripe handoff rejects a live or mismatched receiver before recording an attempt', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'terratec-stripe-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const store = stripeDraftHandoffs(dir);
  for (const receiver of [{accountId: plan.accountId, livemode: true}, {accountId: 'wrong', livemode: false}]) {
    await assert.rejects(() => store.handoff(plan, receiver, {expectedRevision: 0}), {status: 400});
  }
  assert.equal((await store.read(plan)).revision, 0);
});
