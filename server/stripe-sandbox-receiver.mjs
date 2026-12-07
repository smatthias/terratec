const API = 'https://api.stripe.com/v1/';
const API_VERSION = '2024-10-28.acacia';
const invalid = message => Object.assign(Error(message), {status: 502});

function encode(params) {
  const form = new URLSearchParams();
  function append(key, value) {
    if (Array.isArray(value)) {
      for (const item of value) append(key + '[]', item);
    } else if (value !== null && typeof value === 'object') {
      for (const [part, item] of Object.entries(value)) append(`${key}[${part}]`, item);
    } else {
      form.append(key, String(value));
    }
  }
  for (const [key, value] of Object.entries(params)) append(key, value);
  return form;
}

function invoiceFields(invoice) {
  if (invoice?.object !== 'invoice') throw invalid('Stripe returned an invalid invoice');
  return {
    id: invoice.id, livemode: invoice.livemode, status: invoice.status,
    customer: invoice.customer, currency: invoice.currency,
    autoAdvance: invoice.auto_advance, quoteKey: invoice.metadata?.terratec_quote_key
  };
}

function itemFields(item) {
  if (item?.object !== 'invoiceitem') throw invalid('Stripe returned an invalid invoice item');
  return {
    id: item.id, livemode: item.livemode, invoice: item.invoice,
    customer: item.customer, currency: item.currency, amount: item.amount,
    quoteKey: item.metadata?.terratec_quote_key, line: item.metadata?.terratec_line
  };
}

export async function connectStripeSandbox({secretKey, accountId, fetchImpl = fetch}) {
  if (typeof secretKey !== 'string' || !/^(sk|rk)_test_[a-zA-Z0-9]+$/.test(secretKey)) {
    throw Error('Configure a Stripe sandbox secret key on the server');
  }
  if (typeof accountId !== 'string' || !/^acct_[a-zA-Z0-9]+$/.test(accountId)) {
    throw Error('Configure a valid Stripe sandbox account ID');
  }

  async function request(path, {query, operation} = {}) {
    const url = new URL(path, API);
    if (query) url.search = encode(query).toString();
    const headers = {Authorization: 'Bearer ' + secretKey, 'Stripe-Version': API_VERSION};
    if (operation) {
      headers['Idempotency-Key'] = operation.idempotencyKey;
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    const response = await fetchImpl(url, {
      method: operation ? 'POST' : 'GET', headers, redirect: 'error',
      signal: AbortSignal.timeout(15000),
      ...(operation && {body: encode(operation.params)})
    });
    if (!response.ok) throw invalid(`Stripe sandbox request failed (HTTP ${response.status})`);
    return response.json();
  }

  async function list(path, filters) {
    const result = [];
    let cursor;
    for (let page = 0; page < 20; page++) {
      const value = await request(path, {
        query: {...filters, limit: 100, ...(cursor && {starting_after: cursor})}
      });
      if (value?.object !== 'list' || !Array.isArray(value.data) || typeof value.has_more !== 'boolean') {
        throw invalid('Stripe returned an invalid list');
      }
      result.push(...value.data);
      if (!value.has_more) return result;
      const next = value.data.at(-1)?.id;
      if (typeof next !== 'string' || !next || next === cursor) {
        throw invalid('Stripe list pagination did not advance');
      }
      cursor = next;
    }
    throw invalid('Stripe lookup exceeded its page limit');
  }

  const account = await request('account');
  if (account?.object !== 'account' || account.id !== accountId) {
    throw Error('Stripe sandbox key does not match the configured account');
  }

  return {
    accountId,
    livemode: false,
    async createInvoice(operation) {
      return invoiceFields(await request('invoices', {operation}));
    },
    async createItem(operation) {
      return itemFields(await request('invoiceitems', {operation}));
    },
    async find(operation, {params}) {
      const invoice = operation === 'invoice';
      const objects = invoice
        ? await list('invoices', {customer: params.customer})
        : await list('invoiceitems', {invoice: params.invoice});
      const matches = objects.filter(object =>
        object.metadata?.terratec_quote_key === params.metadata.terratec_quote_key &&
        (invoice || object.metadata?.terratec_line === params.metadata.terratec_line));
      if (matches.length > 1) throw invalid('Multiple Stripe records match the pending operation');
      if (!matches.length) return undefined;
      return invoice ? invoiceFields(matches[0]) : itemFields(matches[0]);
    },
    async getInvoice(id) {
      if (typeof id !== 'string' || !/^in_[a-zA-Z0-9]+$/.test(id)) throw Error('Invalid Stripe invoice ID');
      const invoice = await request('invoices/' + id);
      const fields = invoiceFields(invoice);
      if (!Array.isArray(invoice.total_tax_amounts) ||
          !invoice.total_tax_amounts.every(row => Number.isSafeInteger(row?.amount))) {
        throw invalid('Stripe returned invalid draft tax totals');
      }
      const tax = invoice.total_tax_amounts.reduce((sum, row) => sum + row.amount, 0);
      const items = (await list('invoiceitems', {invoice: id})).map(itemFields);
      if (items.some(item => item.livemode !== false || item.invoice !== id)) {
        throw invalid('Stripe invoice list contains items from another invoice or mode');
      }
      return {...fields, subtotal: invoice.subtotal_excluding_tax, total: invoice.total, tax,
        itemIds: items.map(item => item.id)};
    }
  };
}
