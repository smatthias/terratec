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
