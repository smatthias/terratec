# Frozen wall planning v1 compatibility files

These synthetic files were constructed from hand-specified geometry/profiles and
Python standard-library JSON/SHA-256, independently of TerraTec exporters.
`manifest-v1.json` records archived byte hashes and exact expected verification
reports; its own hash is pinned separately in the compatibility test.

The source has two adjoining 6 × 4 × 2.5 m rooms. Total room-facing wall area is
100 m²; the shared span contributes 10 m², leaving 90 m² of unique reference area.
No openings occur in this source.

| Plan | Profiles | Expected result |
| --- | --- | --- |
| Uniform | Block at 0.125 m everywhere | Available, 90 m² net, 11.25 m³ nominal |
| Matched | Both shared faces Brick at 0.25 m; other walls default | Available, 80 m² Block + 10 m² Brick, 12.5 m³ nominal |
| Conflict | Only one shared face overridden | Valid file; shared-profile conflict; net/volume withheld |

Negative vectors include an altered payload with its old checksum and a stale
wall assignment with a correctly recomputed checksum. Neither should verify.

```sh
npm run check:wall-plan -- fixtures/wall-planning/source-v1.json fixtures/wall-planning/matched-plan-v1.json --require-available
node --test shared/wall-planning-compatibility.test.mjs
```

Tests read the frozen files, compare current exporters byte-for-byte, verify exact
reports, check active-room selection compatibility, exercise CLI availability
policy and confirm files remain unchanged. They do not regenerate expected
fixtures at test time. Add versioned cases for new behavior; do not rewrite v1
vectors merely to make a regression pass. Any intentional correction needs an
explicit contract explanation and coordinated independent vector/pin update.
These vectors establish compatibility for the listed cases, not historical
execution, authenticated origin or full physical wall-volume equivalence.
