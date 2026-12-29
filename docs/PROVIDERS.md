# Selected provider configuration

The user selected **Stripe sandbox and OpenAI API** on 19 December 2026.
R08 and R09 remain open until real-provider acceptance evidence exists. Local or
simulated tests and configuration checks do not establish a live connection.

## Configure privately

Use environment variables in the operator process or a private environment file
outside the checkout. Do not put keys in project files, proposal archives, browser
settings or reports. The CLIs do not automatically load `.env` files.

| Variable | Purpose |
| --- | --- |
| `TERRATEC_STRIPE_TEST_KEY` | Stripe sandbox `sk_test_` or `rk_test_` key; live keys are rejected |
| `TERRATEC_OPENAI_API_KEY` | OpenAI API key for the operator's project |
| `TERRATEC_OPENAI_MODEL` | Model available to that API project with Responses JSON-schema support |
| `TERRATEC_DATA_DIR` | Persistent local Stripe handoff/recovery directory |

From the source checkout run `npm run providers:status`. From an extracted archive
run `node scripts/provider-status.mjs`. To supply a private environment file:

```sh
node --env-file=/private/path/terratec.env scripts/provider-status.mjs
```

This prints boolean configuration state and variable names, never secret values.
It makes no network requests and always reports live acceptance as unverified.
`configured-not-verified` means the operator can attempt the provider workflow,
not that the key, permissions, model or account have been accepted by the provider.

## OpenAI proposal workflow

```sh
node --env-file=/private/path/terratec.env scripts/propose-openai-wall-move.mjs project.json "Move the north wall outward by 25 cm" > proposal.json
```

The operator explicitly sends the instruction and active room outline/wall IDs.
The adapter requests one move of at most 0.5 m, then runs the existing geometry,
constraint, opening and project validation. The source file is untouched; import
`proposal.json` for review, preview and explicit Apply in TerraTec. API charges
may apply. Failed/refused/incomplete output does not create an applicable proposal.

The entire HTTP exchange, including body reading, has a 20-second deadline and
64 KiB response limit. Raw remote error bodies are not printed.

## Stripe sandbox workflow

Use the verified accepted-quote packet and account/customer/tax mapping documented
in BILLING_IMPORT.md (under docs/ in a source checkout). Preview locally first:

```sh
node --env-file=/private/path/terratec.env scripts/stripe-sandbox-draft.mjs packet.json mapping.json
node --env-file=/private/path/terratec.env scripts/stripe-sandbox-draft.mjs packet.json mapping.json --submit EXPECTED_REVISION
```

The second command submits sandbox draft invoice/item operations, never finalizes
or sends an invoice, and uses the durable revision/idempotency/reconciliation
workflow. Account, source identity and totals must match before a receipt is stored.
Each HTTP response has a 15-second deadline including its body and a 2 MiB limit.

## Acceptance still required

R08 needs real sandbox draft creation, replay without duplicate creation, matching
totals and interrupted-handoff recovery. R09 needs a real model proposal imported
through review/preview/apply, source-staleness rejection and retained receipt evidence.
Keep credentials out of evidence. Existing CI uses simulated responses and verifies
extracted-package CLIs; it cannot substitute for either live gate.

## Repeatable operator workflow checks

The source checkout provides `npm run providers:check -- --help`. Extracted
archives include the same command under `scripts/check-provider-workflow.mjs`.
Both require `--run-provider`; without it, no request is made. Read-only input
files are bounded to 64 KiB for projects, 2 MiB for billing packets and 16 KiB
for Stripe mappings. Configure private credentials first.

```sh
node --env-file=/private/path/terratec.env scripts/check-provider-workflow.mjs openai project.json "Move the north wall outward by 25 cm" --run-provider > openai-check.json
node --env-file=/private/path/terratec.env scripts/check-provider-workflow.mjs stripe packet.json mapping.json EXPECTED_REVISION --run-provider > stripe-check.json
```

The OpenAI check makes a chargeable API request, validates the returned proposal,
checks stale-source rejection and rehearses preview/apply/undo/redo on a detached
copy. It does not edit the source file, apply anything in the editor, or create an
application receipt. Use --save-run below to retain the exact proposal for editor review. The report lists these remaining acceptance steps.

The Stripe check can create sandbox draft invoice/items through the durable
handoff store. Start with the revision from the existing local Stripe preview
command. It rechecks remote identity, mode, draft status and totals even when
local storage already says complete, then reopens storage and verifies that a
completed-record replay attempts no creation. A stale revision fails; uncertain
writes remain subject to the existing reconciliation workflow. This check is not
proof of live interruption recovery; collect that evidence separately.

Both reports contain `acceptanceComplete:false`. They are local observations, not
signed provider attestations, and a fixture-injected test report is not live
provider evidence. Only a reviewed acceptance record can close R08 or R09.

### Rehearse a lost Stripe invoice response

Use a fresh synthetic quote, a sandbox customer and a single operator. Confirm
revision 0 in the local preview. This command creates a sandbox draft and items.
It leaves the draft in Stripe for review.

```sh
node --env-file=/private/path/terratec.env scripts/check-provider-workflow.mjs stripe-recovery packet.json mapping.json 0 --run-provider > stripe-recovery.json
```

The check refuses an existing local record or a matching remote quote. After
Stripe returns the invoice it deliberately drops the response before the store
records the ID. It reopens the pending record and requires the lookup to return
that same ID before adding items. It then verifies totals and completed replay.
This simulates response loss within one process. It does not kill the process.

If the command fails after a write, keep the data directory and inspect the
sandbox and local preview. Reconcile any uncertain operation before resuming
with the ordinary `stripe` command and current revision. Never delete the record
to reset the check. Retain the report and compare its invoice ID and amounts
against Stripe for operator review. Acceptance remains open.

### Verify the exact OpenAI proposal applied in the editor

Export the source project first. Use a new private directory for each run.
The first command makes a chargeable request. An existing directory stops the
command before the request. Failed runs can leave an empty or partial directory.
Only use a successful run containing both proposal.json and check.json.

```sh
node --env-file=/private/path/terratec.env scripts/check-provider-workflow.mjs openai source.json "Move the north wall outward by 25 cm" --save-run run-01 --run-provider
```

With the same project and active room open, import run-01/proposal.json under
Assisted design commands. Review the wall, distance and reason. Choose Load
reviewed commands, then Preview design commands. Only choose Apply command
batch if the preview matches your intent. Export the application receipt as
receipt.json and the resulting project as result.json before any further edits.

```sh
node scripts/check-provider-workflow.mjs openai-receipt source.json result.json receipt.json run-01
```

This offline command requires no credentials. It recomputes the reviewed move,
checks the receipt against both projects and the archive, and compares all three
hashes with the saved provider report. A consistent result establishes agreement
among local files. The producer label and files are unsigned. Retain the files
privately alongside the operator's observations for R09 review.

## Prepare fresh synthetic acceptance inputs offline

From the source checkout:

```sh
npm run providers:prepare -- --out /private/new-provider-kit --synthetic
```

From an extracted package:

```sh
node scripts/prepare-provider-kit.mjs --out /private/new-provider-kit --synthetic
```

The command writes a new private directory with source.json, an OpenAI instruction,
separate Stripe replay and recovery packets, an incomplete mapping template,
a preparation manifest and an operator README. It makes no provider request.
Synthetic quote acceptance events exist only inside these fixture packets;
no live workspace or real customer record is edited. Every kit receives fresh
job and quote identities, and its two billing packets have distinct export keys.

The mapping deliberately leaves account, Stripe customer and tax choices null.
Fill them explicitly before previewing. Credentials are never copied into the
kit; the manifest records only the existing boolean configuration summary.
Existing output directories, including partial kits, are refused. Files use
private permissions. Preserve a kit and handoff storage once a provider run
starts; create a different kit for a new recovery experiment.

The kit is preparation, not provider evidence. R08 and R09 remain open until
real runs, retained application receipts where required, and operator review
satisfy their acceptance criteria.

## Check a prepared kit before any provider run

```sh
npm run providers:preflight -- /private/provider-kit
npm run providers:preflight -- /private/provider-kit --require-ready
```

Extracted packages include scripts/provider-kit-preflight.mjs for direct Node use.
The offline check reads bounded regular files without changing them. It verifies
the preparation manifest, source project, both billing packets and their distinct
identities, source agreement, instruction, explicit stripe-mapping.json and
configuration presence. The mapping template alone does not count as a mapping.
Missing mappings or configuration appear as pending; invalid or mismatched files
appear as failed. Default mode prints diagnostics; --require-ready exits nonzero
unless every check passes.

Only check names and statuses are printed, alongside summary booleans. Packet
contents, customer/account identifiers, credentials and input error bodies are
not copied into the report. The generated kit's old configuration snapshot is
not used for readiness; the current operator environment is checked.

readyForOperatorReview means local input consistency and configuration presence
only. It does not verify credentials, account access, model permissions, storage
writability, provider provenance or operator acceptance. It makes no requests and
never advances R08 or R09. Continue with the explicit provider workflow only
after reviewing this diagnostic and the kit's instructions.
