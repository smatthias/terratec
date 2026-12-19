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
