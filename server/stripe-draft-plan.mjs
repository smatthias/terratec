import {createHash} from 'node:crypto';
import {verifyBillingImport} from '../shared/billing-import-adapter.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const stripeId = (value, prefix) =>
  typeof value === 'string' && value.startsWith(prefix) && /^[a-zA-Z0-9]+$/.test(value.slice(prefix.length));

export async function planStripeDraft(packetText, mapping) {
  const {exchange, packetSha256} = await verifyBillingImport(packetText);
  const {accountId, localCustomerId, stripeCustomerId, tax} = mapping ?? {};
  if (!stripeId(accountId, 'acct_') || !stripeId(stripeCustomerId, 'cus_') ||
      !exchange.customer.customerId || exchange.customer.customerId !== localCustomerId) {
    throw Error('Map the saved quote customer to an explicit Stripe account and customer');
  }

  const rateId = tax?.mode === 'exclusive' ? tax.rateId : null;
  const taxCents = tax?.mode === 'none' ? 0 : tax?.expectedCents;
  if (tax?.mode !== 'none' && (tax?.mode !== 'exclusive' || !stripeId(rateId, 'txr_') ||
      !Number.isSafeInteger(taxCents) || taxCents < 0)) {
    throw Error('Provide an explicit no-tax or exclusive test tax mapping');
  }

  const {exportKey, netCents} = exchange;
  const currency = exchange.currency.toLowerCase();
  const totalCents = netCents + taxCents;
  if (!Number.isSafeInteger(totalCents)) throw Error('Stripe draft total exceeds the supported range');

  const scope = hash([accountId, exportKey]);
  const invoice = {
    idempotencyKey: `terratec-r08-${scope}-invoice`,
    params: {
      customer: stripeCustomerId,
      currency,
      auto_advance: false,
      automatic_tax: {enabled: false},
      pending_invoice_items_behavior: 'exclude',
      metadata: {terratec_quote_key: exportKey}
    }
  };
  const items = exchange.lines.map(line => ({
    idempotencyKey: `terratec-r08-${scope}-line-${line.number}`,
    params: {
      customer: stripeCustomerId,
      amount: line.amountCents,
      currency,
      description: line.description,
      ...(rateId && {tax_rates: [rateId]}),
      metadata: {terratec_quote_key: exportKey, terratec_line: String(line.number)}
    }
  }));
  const expected = {netCents, taxCents, totalCents, currency};
  const fingerprint = hash({accountId, invoice, items, expected, source: exchange.source.sourceSha256});
  return {accountId, exportKey, packetSha256, fingerprint, invoice, items, expected};
}
