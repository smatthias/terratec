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

## Application receipts

After the editor confirms the exact full-project result of an applied batch,
**Export application receipt** downloads a local v1 `terratec-design-receipt`.
It records the application time, source project/room, ordered command request,
validated proposal hash, actual-result hash, command count and whole-payload
checksum. Reviewed imports also retain their proposal hash and adapter hash when
present; edited drafts lose that imported-origin claim. Local drafts use
`origin: local-draft`. Reviewed unchanged imports use `origin: reviewed-proposal`.

Receipt creation recomputes commands and checks the committed result. A failed
application, changed result or unrelated reviewed proposal cannot create a new
receipt. A receipt is a historical, session-local record: undo and later edits do
not rewrite it, and it does not assert the current project state. The latest
successful receipt survives draft edits while the command panel stays open.
Closing the panel/reloading discards it unless downloaded. Files contain commands
and hashes, not a project backup, persistent audit log or authenticated proof.

`createDesignReceipt(source, commandText, appliedProject, reviewedFileOrNull,
appliedAt)` is the local producer API. SHA-256 canonicalization follows the adapter
contract, excluding only `receiptSha256` from the payload checksum. Output is
limited to 128 KiB. Timestamps are local claims rather than trusted timestamps.

## Read-only archived receipt verification

**Verify an archived receipt** accepts three required files: source project JSON,
result project JSON and receipt JSON. Optionally supply the reviewed plain proposal
or adapter archive. File selection and verification never change the workspace,
command draft, history or latest application receipt. Changing/clearing files
invalidates prior evidence, and stale asynchronous results are discarded.

The verifier checks strict receipt fields/version/origin/count/date, payload
checksum, normalized source identity, a freshly recomputed proposal/request, and
the supplied normalized result. The optional archive is independently verified
and must match proposal and adapter hashes exactly. Reviewed receipts without
an archive report `not-supplied`, not an authenticated review claim. Local drafts
report `not-applicable`; matched supplied archives report `verified`. Any mismatch
rejects verification and clears the prior report.

`verifyDesignReceipt(source, result, receiptText, reviewedArchiveOrNull)` returns
a consistency report with source/result/receipt hashes, count, origin, recorded
time and archive status. Source/result files retain the 64 KiB project JSON limit,
receipts 128 KiB and optional adapter files 192 KiB. Hash consistency cannot prove
that a historical application occurred, authenticate authorship, or validate the
truth of local timestamps or producer reasons.

## Command-line verification

From a source checkout with Node.js 22.12+:

```sh
npm run check:receipt -- source.json result.json receipt.json
npm run check:receipt -- source.json result.json receipt.json --archive proposal.json --require-archive
```

`--archive` accepts a plain proposal or adapter envelope. `--require-archive`
requires a matching reviewed archive; omitting it permits consistency verification
with `archiveStatus: not-supplied`. A local-draft receipt has no reviewed archive
claim and cannot satisfy `--require-archive`.

For machine consumers, call `node scripts/check-design-receipt.mjs` directly to
avoid npm's banner. Success writes one JSON report to stdout and exits 0.
Verification/file failures write JSON `{status: "error", message: ...}` to stderr,
leave stdout empty and exit 1. Invalid arguments exit 2. `--help` writes JSON usage
and exit-code information and exits 0. Flags follow the three positional paths;
unknown, repeated or incomplete flags are rejected. Paths beginning with a dash
must use a relative `./` or absolute prefix.

The CLI reads regular files through bounded file handles, rejects files that
change size during reading and closes handles on failure. Project, receipt and
archive limits match the browser. It never writes inputs, changes application
storage or opens a server/browser. This is a source-checkout command, not a
promise that the CLI is included in portable release archives. Hash consistency
still does not establish authenticity or prove historical execution.

## Frozen interoperability vectors

[Design exchange fixtures](../fixtures/design-exchange/README.md) include
independently constructed source/result projects, requests, plain proposals,
adapter envelopes and all receipt-origin variants. The pinned manifest lists
expected hashes and exact evidence reports. Frozen negative vectors separate
payload corruption from a correctly checksummed but false derived-result claim.

`node --test shared/design-exchange-compatibility.test.mjs` checks read/export
compatibility and CLI behavior against those committed bytes without regenerating
expected outputs. Versioned contracts should retain existing vectors; add cases
for new behavior and review intentional corrections explicitly.

## Capability discovery v1

```sh
npm run design:capabilities
node scripts/design-capabilities.mjs
```

Direct Node execution writes a single JSON `terratec-design-capabilities` report
with `version: 1`. No project files, browser, service or external provider are
required. `--help` returns structured usage; unexpected arguments produce JSON on
stderr and exit 2. The shared producer API is `designCapabilities()` from
`shared/design-capabilities.mjs`; every call returns a fresh serializable object.

The report includes command version, units, all 19 operations and their required
top-level fields, accepted nested cabinet/opening/segment fields, enumerations,
format versions, file/command/solver limits and workflow requirements. The command
validator and report share a frozen top-level field registry; tests cross-check
reported file limits with their implemented constants. Nested dimensions, wall
identities, collisions and solver feasibility still require actual preview.

Discovery is a syntax/capability statement, not admission of a proposed edit or a
promise that a provider is connected. Unknown top-level command fields remain
rejected. Adapters should fail clearly on unsupported capability/command versions
or operations and retain the normal source-bound review/preview/apply path.
Neither discovery nor a producer's interpretation can relax geometry rules or
silently accept an unsupported operation.

## Producer capability preflight

```js
import {preflightDesignCommands} from '../shared/design-preflight.mjs';
const report = preflightDesignCommands(commandJson, receiverCapabilities);
// Only proceed when report.status === 'compatible'. Geometry is still unchecked.
```

`exportProposalAdapter(project, commandJson, review, receiverCapabilities)` now
runs preflight before ordinary source/geometry validation and hashing. The fourth
argument is optional and defaults to this checkout's capabilities. Unsupported
requests throw an error carrying its structured `preflight` report. The normal
proposal payload and frozen v1 exporter bytes remain unchanged.

Preflight checks report/command versions and metre units, operation support in
both producer and receiver, strict top-level command fields, byte/count limits
and replacement segment counts. It applies the narrower receiver/local limits
and never relaxes local requirements. It does not inspect nested geometry values,
resolve room/wall IDs, solve constraints, validate collisions or authorize edits.
Every report has `geometryValidated: false`; compatible syntax still needs the
full source-bound review/preview/apply workflow. A supplied capability report is
an unverified compatibility statement, not authenticated receiver evidence.

```sh
npm run design:preflight -- commands.json
npm run design:preflight -- commands.json --capabilities capabilities.json
```

Direct `node scripts/design-preflight.mjs` produces a JSON report on stdout,
exiting 0 for compatible and 1 for unsupported. File/JSON failures produce JSON
errors on stderr and exit 1; usage errors exit 2. `--help` reports usage. Inputs
are bounded regular files (commands 32 KiB, capabilities 64 KiB) and never written.
No project, browser, server or external provider is needed for this syntax check.

## Local adapter producer CLI

Create a review metadata file with `title`, `producer` and one ordered `reasons`
entry per command, then run:

```sh
npm run design:produce -- project.json commands.json review.json --output new-adapter.json
npm run design:produce -- project.json commands.json review.json --capabilities receiver-capabilities.json --output new-adapter.json
```

The source-checkout CLI reads a saved project snapshot and command/review files,
runs capability preflight, validates the complete project result and produces the
same v1 adapter envelope as the shared API. It never applies commands, changes a
project, starts a server/browser or contacts an external provider. Generated files
still need normal import, ordered review, draft loading, preview and application.
Producer metadata and reasons are supplied claims, not independently inferred.

Without `--output`, direct `node scripts/produce-design-adapter.mjs` writes only
adapter JSON to stdout. With `--output`, it publishes a complete new file using a
same-directory temporary file and exclusive hard-link creation, then emits a JSON
`created` report. Existing output files, directories, symlinks and input paths
cannot be overwritten. Temporary files are cleaned on publication failure.
Filesystems without hard-link support report an error rather than overwrite.
The parent directory must already exist. Use the explicit output option instead
of shell redirection when avoiding accidental input/output clobbering matters.

Success exits 0. Validation/preflight/file errors emit JSON to stderr, leave stdout
empty and exit 1; preflight failures include their structured report. Usage errors
exit 2; `--help` returns JSON usage. Flags follow the three positional paths and
cannot repeat. Project/review/capability inputs are bounded at 64 KiB, commands at
32 KiB; existing nested metadata and proposal size limits remain enforced. Inputs
must be regular files and are never written. Npm adds its usual banner; direct
Node execution is suitable for consumers requiring clean machine-readable stdout.

## Complete workflow regression

The production browser suite now obtains a capability report, invokes the real
local producer CLI with explicit receiver capabilities and imports its generated
file. It checks unchanged source state through review, explicit draft loading and
preview before application. It then exports the actual browser receipt, matches
source/result/proposal/adapter identities, verifies it with the CLI (requiring the
archive), restores the source with undo and independently verifies the historical
receipt through the read-only browser panel. Source and archive files remain
byte-identical.

A successful browser run writes `test-results/design-producer-workflow.json` with
the checked hashes and workflow evidence; existing CI uploads `test-results/`.
Node integration tests also cover the full local producer/review/application/
receipt/verifier chain and reject carrying archive identity onto an edited draft.
The browser evidence file is generated only after the complete browser path
passes. Node tests alone do not establish browser success or authenticated proof.

## R09 provider scope

The user selected OpenAI API on 19 December 2026; OpenAI Responses is the first provider. The first server adapter accepts
one proposed wall move of up to 0.5 m in the active room. It sends the
operator's instruction and the active room's wall IDs and outline. The
project name and other rooms remain local. The key and model are server
configuration. The adapter handles timeouts, refusals and incomplete outputs,
then validates the move through TerraTec's proposal exporter. The resulting
file uses the existing source-bound review and apply workflow.

Simulated provider responses exercise the adapter and stale-source rejection.
The operator command runs from the source checkout or extracted archive:

```sh
node scripts/propose-openai-wall-move.mjs project.json "Move the north wall outward by 25 cm" > proposal.json
```

Set `TERRATEC_OPENAI_API_KEY` and `TERRATEC_OPENAI_MODEL` in the operator
environment. The command sends the instruction and active room geometry
described above. It writes the validated adapter to standard output and
leaves the source file unchanged. Open the adapter in TerraTec's proposal
review before applying it. A real provider smoke run remains pending.

### Parametric edits and cabinet proposals

The optional design mode uses the same credentials and data boundary.
The original command without the flag retains its 0.5 m wall-move scope.
Design mode accepts a different set of operations and can change several
wall dimensions. Review the full geometry changes before applying.

```sh
node scripts/propose-openai-wall-move.mjs --design project.json "Add two birch cabinets 800 mm wide" > cabinets.json
```

OpenAI proposes an instruction and rationale. TerraTec computes cabinet
placement locally, checks the active room and exports one complete proposal.
If a full layout cannot be found, the command fails without partial output.
The provider must specify a material. Review the proposed dimensions, finish,
orientation and costs independently. The provider does not receive local rates.

In the editor, Compare design options works offline. Try `add 2 cabinets`
or `add 2 oak cabinets 800 x 500 x 900 mm` (width × depth × height).
The planner tries two starting corners in rooms up to 30 × 30 m and
keeps existing furniture in place. Omitting the material compares white
board, birch and oak. Replace the illustrative rates with supplier prices.
Costs cover new panel blank area only, excluding sheet waste, hardware,
labour, delivery and tax. Ranking covers the displayed options only.

For walls, try `set north to 500 cm`, `set north and east to 85 degrees`
or `make north and east equal length`. Separate wall edits with semicolons.
The new structured operations are `set-angle` (wall, other, degrees strictly
between 0 and 180) and `equal-length` (wall, other). A numeric angle replaces
the angular rule for that pair. Equal length remains independent. Load a
choice for preview and explicitly apply to record a single undo entry.
