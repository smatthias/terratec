import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pending = new Map();
const fail = (message, status) => Object.assign(Error(message), {status});
const hasId = (id, prefix) => typeof id === 'string' && id.startsWith(prefix) && id.length > prefix.length;

// The receiver supplies normalized sandbox objects and can look up an operation
// by its stable key. An unresolved lookup leaves the attempt pending.
export function stripeDraftHandoffs(dataDir) {
  const directory = resolve(dataDir, 'stripe-draft-handoffs');
  const pathFor = plan => join(directory, digest([plan.accountId, plan.exportKey]) + '.json');

  async function read(plan) {
    let serialized;
    try {
      serialized = await readFile(pathFor(plan), 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return {
        version: 1, revision: 0, fingerprint: plan.fingerprint,
        packetSha256: plan.packetSha256, invoiceId: null, itemIds: [],
        pendingOperation: null, complete: false
      };
    }

    let record;
    try {
      const {record: stored, checksum} = JSON.parse(serialized);
      if (stored?.version !== 1 || !Number.isSafeInteger(stored.revision) ||
          stored.revision < 1 || digest(stored) !== checksum) throw Error('Invalid handoff record');
      record = stored;
    } catch {
      throw fail('Stripe handoff record is unreadable. The original file has been kept.', 422);
    }
    if (record.fingerprint !== plan.fingerprint) {
      throw fail('Stripe handoff conflicts with the existing account and quote key', 409);
    }
    return record;
  }

  async function write(file, current, changes) {
    const record = {...current, ...changes, revision: current.revision + 1};
    const temporary = `${file}.${randomUUID()}.tmp`;
    await mkdir(directory, {recursive: true});
    try {
      await writeFile(temporary, JSON.stringify({record, checksum: digest(record)}) + '\n', {
        flag: 'wx', mode: 0o600
      });
      await rename(temporary, file);
    } finally {
      await rm(temporary, {force: true});
    }
    return record;
  }

  async function run(plan, receiver, expectedRevision, file) {
    let record = await read(plan);
    if (record.revision !== expectedRevision) throw fail('Stripe handoff changed. Reload before retrying.', 409);
    if (record.complete) return record;
    if (receiver.accountId !== plan.accountId || receiver.livemode !== false) {
      throw fail('The receiver must match the configured Stripe sandbox account', 400);
    }

    async function perform(operation, request, create, validate, changes) {
      let result;
      if (record.pendingOperation !== null) {
        if (record.pendingOperation !== operation) throw fail('Stripe handoff operation is inconsistent', 422);
        result = await receiver.find(operation, request);
        if (!result) throw fail('Stripe attempt remains unresolved. Reconcile the sandbox before retrying.', 409);
      } else {
        record = await write(file, record, {pendingOperation: operation});
        result = await create(request);
      }
      if (!validate(result)) throw fail('Stripe response does not match the planned sandbox operation', 502);
      record = await write(file, record, {...changes(result.id), pendingOperation: null});
    }

    const matchesInvoice = invoice => invoice?.livemode === false &&
      hasId(invoice.id, 'in_') && invoice.status === 'draft' &&
      invoice.customer === plan.invoice.params.customer && invoice.currency === plan.expected.currency &&
      invoice.autoAdvance === false && invoice.quoteKey === plan.exportKey;
    if (!record.invoiceId) {
      await perform('invoice', plan.invoice, request => receiver.createInvoice(request),
        matchesInvoice, invoiceId => ({invoiceId}));
    }
    for (let index = record.itemIds.length; index < plan.items.length; index++) {
      const item = plan.items[index];
      const request = {...item, params: {...item.params, invoice: record.invoiceId}};
      await perform(`item:${index + 1}`, request, value => receiver.createItem(value),
        result => result?.livemode === false && hasId(result.id, 'ii_') &&
          result.invoice === record.invoiceId && result.currency === plan.expected.currency &&
          result.customer === item.params.customer && result.amount === item.params.amount &&
          result.quoteKey === plan.exportKey && result.line === item.params.metadata.terratec_line &&
          !record.itemIds.includes(result.id),
        id => ({itemIds: [...record.itemIds, id]}));
    }

    const invoice = await receiver.getInvoice(record.invoiceId);
    if (!matchesInvoice(invoice) || invoice.id !== record.invoiceId ||
        invoice.subtotal !== plan.expected.netCents || invoice.tax !== plan.expected.taxCents ||
        invoice.total !== plan.expected.totalCents ||
        !Array.isArray(invoice.itemIds) || invoice.itemIds.length !== record.itemIds.length ||
        !record.itemIds.every(id => invoice.itemIds.includes(id))) {
      throw fail('Stripe draft contents or totals do not reconcile', 502);
    }
    return write(file, record, {complete: true});
  }

  return {
    read,
    async handoff(plan, receiver, {expectedRevision} = {}) {
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
        throw fail('Provide a valid Stripe handoff revision', 400);
      }
      const file = pathFor(plan);
      const handoff = (pending.get(file) ?? Promise.resolve()).then(() => run(plan, receiver, expectedRevision, file));
      const tail = handoff.catch(() => {});
      pending.set(file, tail);
      try {
        return await handoff;
      } finally {
        if (pending.get(file) === tail) pending.delete(file);
      }
    }
  };
}
