# Reference billing import and receipts

The accepted-quote billing exchange now feeds a local reference receiver named
`terratec-reference-billing-v1`. It establishes an adapter contract, draft mapping
and import receipts. It is not connected to an external billing provider.
Reference drafts live only in the open panel's session; closing/reloading it
clears that ledger. No invoice number, tax calculation or payment entry is made.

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
Provider-specific mappings, remote transactions and durable draft/receipt
storage are separate follow-ups. Existing billing JSON/CSV contracts are unchanged.
