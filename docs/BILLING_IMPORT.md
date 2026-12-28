# Reference billing import and receipts

The accepted-quote billing exchange now feeds a local reference receiver named
`terratec-reference-billing-v1`. It establishes an adapter contract, draft mapping
and import receipts. It is not connected to an external billing provider.
Reference drafts and receipts persist on the local TerraTec server and can be
reloaded after closing the panel or restarting the application. No invoice number, tax calculation or payment entry is made.

## Packet and replay

**Export reference billing packet** requires a saved accepted quote with a saved
customer. The v1 JSON packet contains the selected quote, its job/revision IDs,
full source manifest, the derived existing billing exchange and a packet hash.
Only the selected saved quote is retained in the packet revision. The source
manifest and saved quote are needed to replay quantities and amounts; exported
packets therefore include the corresponding project/customer snapshot data.

Import validates strict envelope/target fields and checksum, then runs the same
accepted-quote, manifest and saved-costing checks as billing exchange export.
A rehashed packet containing false exchange totals still fails replay. Packets
are bounded to 2 MiB. Draft lines preserve quantity, rateCents, ratePerUnits and
amountCents exactly, including per-minute and per-metre rate denominators. Saved
rounded minor-unit amounts are copied rather than repriced by the receiver.

## Duplicate keys and conflicts

The reference ledger holds at most 100 drafts, keyed by the existing stable
quote exportKey. Re-importing the same economic draft returns `duplicate` without
adding or overwriting a draft, including a re-export with a different timestamp
or a restored job ID/name. The draft's identity retains quote/revision/source
hash, customer, lines and totals; the receipt retains the packet's full job
provenance. Reusing the same key with changed amounts/customer/source claims
fails as a conflict. Ledger integrity is checked before import; failures leave
the prior ledger and quote records unchanged.

## Receipts

**Export billing import receipt** saves the latest reference result as v1 JSON.
It binds imported/duplicate status, target, stable quote key, packet hash,
reference document ID/hash and source job/quote IDs. **Verify billing import
receipt** checks that receipt against the last successfully imported packet,
including packet replay and draft reconstruction. A receipt for an earlier
re-export does not verify against a different packet hash even if the draft is
a duplicate. Receipts are bounded to 16 KiB. Verification changes no ledger,
quote lifecycle or saved job, and source changes discard stale asynchronous UI
results.

These are consistency receipts from the reference receiver. Checksums do not
prove an external service transaction, authenticated acceptance or tax validity.
Provider-specific mappings and remote transactions remain separate follow-ups.
Durable local storage is described below. Existing billing JSON/CSV contracts are unchanged.

## Durable reference store

`GET /api/billing/reference` loads the saved ledger and receipt history. `PUT`
accepts `expectedRevision` and `packetText`; the server verifies and imports the
packet, rather than trusting a client-generated draft or receipt. Single-process
imports are serialized and written through an exclusive temporary file followed
by atomic rename. A stale revision or same-key conflict returns HTTP 409; reload
before retrying a stale revision. Invalid packets return 400, invalid persisted
replay data returns 422, and unsupported methods/media types return 405/415.

Each unique imported/duplicate receipt is retained alongside its packet. Repeating
an already stored duplicate receipt returns the existing result without changing
bytes or incrementing the revision. The first repeated packet adds a duplicate
receipt; subsequent identical retries do not add more copies. Draft count stays
one per economic quote key. The panel reloads the durable ledger and lets users
select/download prior receipts, including after closing and reopening it.

The store supports at most 100 drafts, 200 distinct import receipts and 16 MiB
of persisted JSON. Packet input remains bounded to 2 MiB; the HTTP request allows
4 MiB plus envelope overhead to account for JSON string escaping. Limits reject
new work without evicting old records. The version-1 revision equals receipt
history length; read verification replays every import in order and compares the
entire derived ledger and receipt history.

Corrupted or unsupported `billing-reference.json` is preserved, and storage
checks report `BILLING_REFERENCE_INVALID`. No reset/overwrite shortcut is exposed.
The packaged recovery smoke verifies drafts and receipts after restart,
installation replacement and offline data-directory backup recovery. Like the
other local stores, revision serialization applies within one server process;
it is not a cross-process file lock. Jobs and quote lifecycle records are never
changed by reference imports. This remains a local reference draft store, not an
external invoice or payment system.

## Portable reference-store backups

**Export reference billing backup** downloads the loaded reference store as a
checksummed `terratec-billing-store-backup` v1 JSON file. It includes all drafts,
source packet text and receipt history, including embedded customer/project
snapshots. Export first replays the record; identical records export identical
bytes. The envelope supports up to 17 MiB around the existing 16 MiB record limit.
An empty revision-0 store can be exported and verified as an empty backup.

**Verify reference billing backup** is read-only. It checks strict envelope fields
and checksum, then runs the same shared ordered import/receipt replay used by
live store reads. It compares every derived draft, receipt, unique receipt hash
and revision/history count. Rehashed false ledger or receipt data still fails.
Reports distinguish **matches**, **different** and **unchecked** loaded-store
comparisons; a different intact backup remains consistent. Reload the reference
store for a current comparison. Failed checks clear prior reports; changed inputs
discard stale asynchronous work. Verification itself never restores data; the separate guarded restore flow is described below.

```
npm run check:billing-backup -- backup.json
npm run check:billing-backup -- backup.json --store billing-reference.json --require-match
```

The optional comparison file is the raw four-field reference record from a GET
response or stored file, not the import response's extra runtime result. Both
CLI inputs must be regular files within 17 MiB; the nested store still enforces
its tighter limits. Exit 0 means consistent replay; strict `--require-match`
also requires the comparison store to match. Invalid replay or strict mismatch
returns 1 with JSON stderr; bad arguments, including strict mode without a store,
return 2. Run `node scripts/check-billing-backup.mjs` directly for clean JSON
stdout. Inputs are never modified. Checksums prove consistency, not external
provider transactions, and backups are not invoice/payment exports.

## Restore into an empty reference store

Verify a backup in the panel, then choose **Restore verified billing backup into
empty store**. The button requires a successfully loaded empty target, a valid
nonempty backup and an unchanged verification result. The server verifies the
entire backup again; it does not trust a browser success flag. Success reloads
saved drafts/receipt history into the panel. Existing job/quote records are not
modified, and no external invoice or payment transaction is performed.

`POST /api/billing/reference/restore` accepts `expectedRevision` and `backupText`
with a bounded JSON envelope (twice the 17 MiB backup limit plus 4 KiB for string
escaping). It requires the current store revision and an empty reference store.
Invalid backups/payloads reject with 400, stale or populated targets with 409,
and corrupt existing store files with 422. There is no overwrite, clear or merge
option. The saved source revision and receipt history are preserved exactly as
normalized by replay. Repeating restore into the populated target rejects;
reload and compare instead. An empty backup is a no-op at the API and creates
no empty store file; the UI has no restore action for empty backup content.

Restores share the import queue. The fully written temporary file is published
using an exclusive hard link, then its temporary name is removed. If another
restore creates the target meanwhile, publication fails without replacing it.
This requires hard-link support within the configured data directory. As with
normal imports, run one server writer per data directory; it is not a global
multi-process transaction with other writers.

Unit/API tests exercise receipt preservation, post-restore deduplication,
competing restores, stale revisions, corrupt backups/targets and unchanged target
bytes. The packaged smoke restores into a fresh application data directory,
restarts it and rejects a second restore without changing the saved record.
Browser coverage uses an isolated empty test server and verifies that the
original reference store stays unchanged.

## R08 selected sandbox target

The user selected Stripe sandbox on 19 December 2026. Stripe Invoicing is the first sandbox provider. The handoff starts from
the existing verified accepted-quote packet. Map the saved customer ID to an
explicit sandbox customer in the configured Stripe account. Preserve the quote
currency and rounded minor-unit line amounts. Require explicit fixture tax
mappings and reconcile the returned subtotal, tax and total before recording a
provider receipt.

Create sandbox drafts with automatic advancement disabled. Keep a durable
record keyed by account and quote export key, with the packet hash, remote IDs
and the state of each operation. Reuse an operation's idempotency key on retry;
when a previous result cannot be established, reconcile before attempting
another creation. Exercise a duplicate, a conflicting packet, a stale write
and an interrupted handoff as part of sandbox acceptance.

Provider selection is confirmed; sandbox access, customer/tax mappings and live acceptance remain pending.

### Sandbox CLI

Set `TERRATEC_DATA_DIR` to the intended local data directory. Supply the verified
accepted-quote packet and a mapping JSON file with `accountId`, `localCustomerId`,
`stripeCustomerId`, and `tax`. Tax is either `{"mode":"none"}` or
`{"mode":"exclusive","rateId":"txr_…","expectedCents":123}` using sandbox values.
The source customer must have a saved ID.

```sh
node scripts/stripe-sandbox-draft.mjs packet.json mapping.json
node scripts/stripe-sandbox-draft.mjs packet.json mapping.json --submit EXPECTED_REVISION
```

The first command reads the expected totals and current handoff revision
locally. The second requires a server-side `TERRATEC_STRIPE_TEST_KEY` and uses
the displayed revision. The receiver verifies the account, creates only draft
invoices and invoice items, and binds recovery lookups to quote and line
metadata. An unresolved or ambiguous lookup leaves the attempt pending.

The CLI regression simulates a successful remote write followed by a lost
response, first for the invoice and then for its first item. It restarts the
process after each failure, verifies stale revision rejection, and compares
remote write counts before and after replay. This exercises the local CLI,
handoff storage and recovery together using simulated Stripe responses.
