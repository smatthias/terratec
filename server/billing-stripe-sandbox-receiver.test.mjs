import assert from 'node:assert/strict';
import {test} from 'node:test';
import {connectStripeSandbox} from './stripe-sandbox-receiver.mjs';

const key = 'sk_test_Fixture';
const accountId = 'acct_Fixture';
const metadata = {terratec_quote_key: 'terratec:quote:test'};
const invoice = {
  object: 'invoice', id: 'in_Fixture', status: 'draft', auto_advance: false,
  livemode: false, customer: 'cus_Fixture', currency: 'eur', metadata,
  subtotal_excluding_tax: 125, total: 150, total_tax_amounts: [{amount: 25}]
};
const item = {
  object: 'invoiceitem', id: 'ii_Fixture', invoice: invoice.id, customer: invoice.customer,
  currency: 'eur', amount: 125, livemode: false, metadata: {...metadata, terratec_line: '1'}
};
const list = (data, has_more = false) => ({object: 'list', data, has_more});

test('Stripe sandbox receiver authenticates the account, encodes operations and reconciles paginated records', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({url, options});
    assert.equal(url.origin, 'https://api.stripe.com');
    assert.equal(options.headers.Authorization, 'Bearer ' + key);
    assert.equal(options.headers['Stripe-Version'], '2024-10-28.acacia');
    assert.equal(options.redirect, 'error');
    if (url.pathname === '/v1/account') return Response.json({object: 'account', id: accountId});
    if (options.method === 'POST') {
      return Response.json(url.pathname === '/v1/invoices' ? invoice : item);
    }
    if (url.pathname === '/v1/invoices/' + invoice.id) return Response.json(invoice);
    if (url.pathname === '/v1/invoices') {
      assert.equal(url.searchParams.get('customer'), invoice.customer);
      return Response.json(url.searchParams.has('starting_after')
        ? list([invoice])
        : list([{...invoice, id: 'in_Unrelated', metadata: {}}], true));
    }
    assert.equal(url.pathname, '/v1/invoiceitems');
    assert.equal(url.searchParams.get('invoice'), invoice.id);
    return Response.json(list([item]));
  };
  const receiver = await connectStripeSandbox({secretKey: key, accountId, fetchImpl});
  const createInvoice = {idempotencyKey: 'invoice-key', params: {
    customer: invoice.customer, metadata, auto_advance: false, automatic_tax: {enabled: false}
  }};
  const createItem = {idempotencyKey: 'line-key', params: {
    invoice: invoice.id, amount: 125, metadata: item.metadata, tax_rates: ['txr_Fixture']
  }};

  assert.equal((await receiver.createInvoice(createInvoice)).id, invoice.id);
  assert.equal(calls.at(-1).options.headers['Idempotency-Key'], 'invoice-key');
  assert.equal(calls.at(-1).options.body.get('automatic_tax[enabled]'), 'false');
  assert.equal((await receiver.createItem(createItem)).id, item.id);
  assert.equal(calls.at(-1).options.body.get('tax_rates[]'), 'txr_Fixture');
  assert.equal((await receiver.find('invoice', createInvoice)).id, invoice.id);
  assert.equal(calls.at(-1).url.searchParams.get('starting_after'), 'in_Unrelated');
  assert.equal((await receiver.find('item:1', createItem)).line, '1');
  const draft = await receiver.getInvoice(invoice.id);
  assert.deepEqual([draft.subtotal, draft.tax, draft.total, draft.itemIds], [125, 25, 150, [item.id]]);
});

test('Stripe sandbox receiver rejects live keys, wrong accounts and ambiguous reconciliation', async () => {
  const neverFetch = () => assert.fail('Unexpected request');
  await assert.rejects(() => connectStripeSandbox({
    secretKey: 'sk_live_Fixture', accountId, fetchImpl: neverFetch
  }), /sandbox secret key/);
  await assert.rejects(() => connectStripeSandbox({
    secretKey: key, accountId, fetchImpl: async () => Response.json({object: 'account', id: 'acct_Other'})
  }), /does not match/);
  const receiver = await connectStripeSandbox({
    secretKey: key, accountId,
    fetchImpl: async url => url.pathname === '/v1/account'
      ? Response.json({object: 'account', id: accountId})
      : Response.json(list([invoice, {...invoice, id: 'in_Duplicate'}]))
  });
  await assert.rejects(() => receiver.find('invoice', {params: {customer: invoice.customer, metadata}}),
    /Multiple Stripe records/);
});
