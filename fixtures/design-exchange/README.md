# Frozen design exchange interoperability fixtures

These synthetic v1 files were assembled with hand-specified source/result geometry
and Python standard-library JSON and SHA-256. TerraTec's exporters were not used
to construct their expected payloads or hashes. Tests must read these committed
files, not regenerate expected values with the implementation under test.

`manifest-v1.json` records every JSON file's byte hash, expected evidence reports
and the source/result/archive pairing for each valid receipt. Its own hash is
pinned separately in `shared/design-exchange-compatibility.test.mjs`.

| Case | Commands | Expected geometry |
| --- | --- | --- |
| `wall` | Move north wall outward by 0.5 m | Width 6 m, depth 4.5 m; north Z = -2.5 m |
| `mixed` | Same move, add door, lock south-west, fix south length | Same outline; north door at offset 1 m; point (-3, 2); south length 6 m |

Both cases use `source-v1.json`. Each has a complete request, normalized result,
plain proposal, adapter envelope and local/plain-reviewed/adapter-reviewed receipt.
`invalid-derived-proposal-v1.json` has a correct payload checksum but a false
expected-result hash. `invalid-checksum-receipt-v1.json` alters the command count
without updating its checksum.

Example source-checkout verification:

```sh
npm run check:receipt -- fixtures/design-exchange/source-v1.json fixtures/design-exchange/mixed-result-v1.json fixtures/design-exchange/mixed-receipt-adapter-v1.json --archive fixtures/design-exchange/mixed-adapter-v1.json --require-archive
node --test shared/design-exchange-compatibility.test.mjs
```

The compatibility tests independently check canonical hashes with Node crypto,
match hand-specified results against executed commands, reproduce exporter bytes,
verify expected reports and run the CLI against all receipt origins. They also
reject frozen invalid vectors and verify that CLI checks leave files unchanged.
These fixtures establish v1 format compatibility for the listed cases, not
historical execution, authenticated authorship, every possible geometry or
cross-platform renderer behavior. The fixed receipt timestamp is synthetic.

Treat changes as a deliberate contract decision: add new versioned cases for
new behavior. Do not silently rewrite v1 files or their pinned manifest to make
regressions pass. A justified correction must explain the old/new expected
contract and update the independent vectors and pin together.
