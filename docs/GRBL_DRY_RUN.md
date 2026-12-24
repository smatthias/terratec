# R15 offline dry-run review

This source-checkout tool compares files only. It never connects to a controller,
sends commands or approves operation. R15 requires the qualified operator's
separate machine-specific procedure, authorization, trial and reviewed evidence.

Use a profile JSON object with exactly these fields.

| Field | Required content |
| --- | --- |
| machineId | Named machine or asset ID |
| controller | Declared GRBL 1.1 version, optionally with a revision letter |
| operator | Operator identifier |
| procedure | Approved procedure identifier and revision |
| variant | Exact key from [the R06 digest list](../fixtures/controller-grbl/r06-nc-sha256.json) |
| limits | Actual travelX, travelY, offsetX, offsetY, maxDepth, maxSafeZ, maxFeed, maxRpm, maxToolDiameter and fixtures array in the existing machine setup format |

The reference fixture's values describe a software test. Supply the actual
machine profile independently. All panel faces are checked even for a single
face file. Face-specific fixture scopes use A or B and the part ID is panel.
Use the retained .export.nc file from R06, without edits or newline conversion.

```sh
node scripts/check-grbl-dry-run.mjs profile.json program.nc > review.json
node scripts/check-grbl-dry-run.mjs profile.json program.nc observation.json > reviewed.json
```

For each trial retain the original review and a separate observation containing
reviewSha256 from the review, observedAt in UTC ISO format with milliseconds,
outcome (interrupted, discrepancy or completed), and nonempty notes. Keep a
separate set per attempt. After interruption, recheck the same inputs and retain
the hold report for independent review. There is no resume function. Changes to
the profile or variant require a fresh review. The command has no persistent
history and cannot detect omitted observations or authenticate the operator.

Exit 0 means the comparison passed and operator action or independent review
remains. Exit 1 indicates invalid inputs or blocked setup, 2 invalid usage and
3 a hold. Every report leaves acceptanceComplete false.

The 24 reference digests were regenerated with the exporter from R06 commit
4a6292cda5a0a2618d36833d820d801980fa9b2c and its frozen design, using the
variant matrix in scripts/check-grbl-controller.mjs. Some face B programs
are identical across arc modes. Review identity includes the named variant.
