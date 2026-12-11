import {readFile} from 'node:fs/promises';
import {planStripeDraft} from '../server/stripe-draft-plan.mjs';
import {stripeDraftHandoffs} from '../server/stripe-draft-handoff.mjs';
import {connectStripeSandbox} from '../server/stripe-sandbox-receiver.mjs';

try {
  const [packetPath, mappingPath, mode, revisionText, ...extra] = process.argv.slice(2);
  if (!packetPath || !mappingPath || extra.length ||
      (mode !== undefined && (mode !== '--submit' || !/^\d+$/.test(revisionText ?? '')))) {
    throw Error('Usage: node scripts/stripe-sandbox-draft.mjs packet.json mapping.json [--submit EXPECTED_REVISION]');
  }
  const [packetText, mappingText] = await Promise.all([
    readFile(packetPath, 'utf8'), readFile(mappingPath, 'utf8')
  ]);
  const plan = await planStripeDraft(packetText, JSON.parse(mappingText));
  if (!process.env.TERRATEC_DATA_DIR) throw Error('Set TERRATEC_DATA_DIR for Stripe sandbox handoff storage');
  const store = stripeDraftHandoffs(process.env.TERRATEC_DATA_DIR);
  let record = await store.read(plan);
  if (mode === '--submit') {
    const receiver = await connectStripeSandbox({
      secretKey: process.env.TERRATEC_STRIPE_TEST_KEY, accountId: plan.accountId
    });
    record = await store.handoff(plan, receiver, {expectedRevision: Number(revisionText)});
  }
  console.log(JSON.stringify({expected: plan.expected, record}, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
