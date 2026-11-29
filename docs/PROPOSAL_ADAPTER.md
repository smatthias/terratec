# Proposal adapter contract v1

A local adapter can wrap a validated TerraTec design proposal with a title,
producer label and one reason per command. No provider, language model, network
service or external execution is connected by this contract.

```js
import {exportProposalAdapter} from '../shared/proposal-adapter.mjs';
const file = await exportProposalAdapter(project, commandJson, {
  title: 'Extend the studio',
  producer: 'Example adapter v1',
  reasons: ['Move the north wall outward to create more floor space.']
});
```

`commandJson` uses the existing bounded command v1 format. The normal command
validator and solver must accept the full batch before a file can be created.
The project is captured before hashing; metadata is copied before asynchronous
work. Output is deterministic for identical source, commands and metadata.

## Envelope

| Field | Contract |
| --- | --- |
| `format` | `terratec-proposal-adapter` |
| `version` | Integer `1` |
| `proposal` | A complete checksummed `terratec-design-proposal` v1 object |
| `review.title` | Nonblank string, at most 120 characters |
| `review.producer` | Nonblank string, at most 120 characters; an unverified label |
| `review.reasons` | One nonblank string per command, in request order, each at most 500 characters |
| `adapterSha256` | Lowercase SHA-256 of the canonical envelope excluding this field |

Unknown or missing envelope/review fields are rejected. Canonical JSON recursively
sorts object keys, preserves array order, uses JSON.stringify without whitespace,
and hashes UTF-8 bytes. The complete adapter file is limited to 192 KiB; the inner
proposal remains limited to 128 KiB and commands retain their 32 KiB/20-command
limits. Adding/removing/reordering commands requires regenerating the inner
proposal and matching reasons, then hashing the complete adapter envelope.

## Verification and review

`reviewDesignProposal(project, text)` accepts either this adapter envelope or a
plain proposal v1 file. It verifies the outer checksum, strict metadata, inner
checksum, current whole-project/active-room source and recomputed result. It
returns the verified command text, source/proposal hashes and ordered review rows
with index, operation, target, reason and the complete command object. Plain files
have no producer or invented reasons. The function does not mutate the project.

The UI imports into a read-only review panel. Expand command details to inspect
all fields and any adapter reason. **Discard proposal review** keeps the draft and
project unchanged. **Load reviewed commands** replaces the draft only, after
checking that the source/draft still match. A fresh normal preview and explicit
application are required. Draft/project changes clear stale review data.

Descriptions are displayed as escaped text, not HTML. Titles, producer names and
reasons remain unverified claims. Checksums detect inconsistent content; they do
not prove authorship, correctness of a claimed purpose, or trusted origin. Reasons
never alter command semantics or bypass geometry, locking or linked-room checks.
This contract does not support partial acceptance, reordering or rebasing onto a
changed source: edit the draft, validate and create a new proposal instead.
