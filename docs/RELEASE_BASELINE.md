# R01 release baseline — accepted 22 December 2026

Prepared 5 December 2026 on `feature/toolset`. This is the concrete working
baseline for the [18-package finish checklist](FINISH_CHECKLIST.md).
**R01 accepted after review of all nine decisions and the fixture register.** On 22 December
2026 the user confirmed the R05 interchange target, the three-axis GRBL 1.1
router class and Matthias Sczepan as workshop pilot owner. The delegated model selection
is the standard SainSmart Genmitsu 4040-PRO. The scope review retains all
18 packages and the exclusions in the finish checklist. Matthias Sczepan
owns workshop pilot coordination, including arranging the R15 trial for
R16. A separately authorized operator must carry out R15.
The inherited milestone percentages stay frozen.

## Local baseline for independent work

| Area | Working target | Acceptance evidence required |
| --- | --- | --- |
| Deployment | One local user; Ubuntu 22.04 Linux x64; Node 22 runtime; extracted archive and Linux container | Clean installation, native geometry, asset loading, project save/reload and full-volume backup/restore. Existing CI uses these targets; final release must rerun at a fixed source revision. |
| Browser | Chromium pinned by the repository's Playwright lockfile | Source and extracted-package workflows at desktop 1920×1080 and narrow 390×844; usable controls, keyboard cancellation, no unexpected page errors or external asset dependency. Narrow viewport evidence is not mobile OS certification. |
| Project model | Existing schema 1–12 read support; metres; convex 3–32-wall rooms; at most 16 rooms; 64 KiB project JSON | Boundary failures remain explicit; save/JSON round trips retain IDs, room aliases, placements and design references. |
| Solver | Existing bounded solver and residual policy: 256 iterations, tolerance 1e-6 | Diagnostics, retained locks, repair source checks and atomic failure; no relaxed rules without an explicit user choice. |
| Workspace | Room shell, shared furniture design, placement, material editing and history | Named fixture outcomes below, explicit copy independence, cross-room propagation, no orphan references, undo/redo and restart persistence. Designer edit stacks remain session-only. |
| Drawings | Existing JSON, SVG, printable/tiled sheets and documented CSV reports | Units, scope and source identity remain explicit; independent expected quantities for R04. Scoped R2000 building DXF compatibility is accepted under R05; see its acceptance report. |
| Runtime failure | Existing 5-second native subprocess timeout and current bounded file envelopes | R14 verifies timeout, storage, and rejected-input behavior on Ubuntu 22.04 x64 with Node 22. Fixture latency and Node memory budgets are recorded in [R14 validation](R14_VALIDATION.md). |

No new runtime/platform support is claimed by this document. Additional platform
selection belongs to the R01/R13 decision below; the current local baseline is
sufficient to start R02/R03 independently.

## Acceptance fixture register

| Fixture / suite | Purpose | Concrete expected result |
| --- | --- | --- |
| [local-workshop-v1.json](../fixtures/acceptance/local-workshop-v1.json) | R02 shared-design lifecycle across rooms | 3 rooms, 2 independently identified designs, 3 placements. Active room is `room-1`. Original is placed in Studio (legacy display name Room 1) and Kitchen; duplicate is placed only in Store. Kitchen height is 1 m. All placed footprints start at 0.6×0.56 m and height 0.72 m. Kitchen placement is rotated 90°. |
| Same local fixture, edited copy | Duplicate independence | Editing `acceptance-copy` updates only the Store copy. Original design and its Studio/Kitchen placements remain byte-for-byte unchanged except shared project bookkeeping. |
| Same local fixture, original edit | Shared propagation and rejection | An original height of 0.9 m fits both references. A height of 1.2 m is rejected by Kitchen with no project/history commit. Removing one original placement must not allow deletion while the other room still references it. |
| Same local fixture, complete lifecycle | Safe deletion and persistence | Removing both original placements permits deleting only the original design. The independent duplicate remains valid through save/restart. Generated source JSON is an acceptance seed, not proof that the UI lifecycle has passed. |
| [wall-planning manifest](../fixtures/wall-planning/manifest-v1.json), [wall-cost manifest](../fixtures/wall-cost/manifest-v1.json) | R04 quantities and costing | Use their independently documented expected/invalid vectors; keep geometry, shared construction and material cost scopes separate. |
| [machine-setup manifest](../fixtures/machine-setup/manifest-v1.json) | R06 software baseline | Existing clear/blocked fixture evidence; does not establish a real controller or machine's suitability. |
| [design-exchange source](../fixtures/design-exchange/source-v1.json) | R09 reviewed proposals | Bounded source-bound proposal/receipt checks; a local producer is not a real provider integration. |
| [TerraFlux model](../fixtures/terraflux/model-v1.json), [native reference](../fixtures/terraflux/native-render-osmesa-reference.json) | R10 receiver baseline | Retain parser/render provenance. These are rendering evidence, not physical simulation acceptance. |
| Existing packaged-browser and source-browser scripts | Regression envelope | Retain prior scenarios and add named missing acceptance cases; one final source revision must pass the complete matrix in R17. |

## Release scope decisions

[release-scope.json](release-scope.json) records the current choices. Run
`node scripts/check-finish-plan.mjs --scope` to print all decisions and return
a nonzero status while any remain unresolved. The nine entries cover platform,
format and reader, controller, physical machine, billing, assisted design,
physics, compatibility and pilot ownership. Each entry counts once. The existing
fixture register, runtime budgets and exclusions still apply.

Use null for an unresolved entry. Record the actual machine model or asset ID
when confirmed. Pilot ownership does not confer machine operator authorization. Keep credentials and personal contact information out
of this file. Update the table and review the scope before changing R01 in the
checklist. A filled register alone grants no acceptance.

## Evidence and remaining work

| Target | Current state | Work blocked until selected |
| --- | --- | --- |
| Supported OS/architecture | Ubuntu 22.04 Linux x64 with Node 22 | R13 accepted at ec30b16 for Ubuntu. Debian 13 remains a tested candidate. Any platform expansion needs its own package evidence. |
| Additional interchange format and target application | Confirmed R2000 (AC1015) building DXF with LibreCAD 2.2.1.5 | R05 records supported elements, units, export/read-only verification and losses. |
| CNC controller and actual machine | SainSmart Genmitsu 4040-PRO, three axes, GRBL 1.1 family. | R06 software scope accepted against pinned 1.1h parser/fixtures; R15 actual machine, limits and qualified operator. |
| Billing provider | User selected Stripe sandbox on 19 December 2026; draft handoff adapter exists | R08 still needs sandbox credentials, account/customer/tax mappings and live acceptance evidence. No live invoice issuance is implied. |
| AI provider | User selected OpenAI API on 19 December 2026; Responses wall-move adapter exists | R09 still needs a server-side API key, selected model and real-provider smoke evidence. |
| TerraFlux scenario and receiver commit | Closed 6 × 4 m water-storage fixture on TerraFlux Physics 8fbe639 | R10 and R11 accepted at ec038a3 for the source-checkout CLI; see [receiver scope](R10_VALIDATION.md). |
| Supported old-release compatibility window | Pre-R07 commit 8777a6c is the oldest validated source | R12 accepted through c40693c for retained container sample data and the old-runtime history fixture. R17 reruns the scoped checks. |
| Resource model and workshop pilot | Local single-process scheduling accepted in R07. Matthias Sczepan owns the pilot. Workshop access and pilot evidence remain open. | R16; existing sheet-capacity planning remains supported. |
| Runtime performance acceptance | Scoped R14 fixture budgets accepted on the Ubuntu/Node 22 baseline | Integrated release reruns under R17; broader load and browser or native-child memory require their own measurements. |

Do not infer a choice from silence or close R01 because defaults were written.
Record supplied choices here, including explicit deferrals and their effect on
release scope. Deferring a package does not make the full 18-package plan complete.

## Machine selection evidence

The [4040-PRO manual](https://m.media-amazon.com/images/I/B1FAjwwY5BL.pdf)
lists GRBL 1.1f compatibility and a 400 × 400 × 78 mm work area. The
[standard kit](https://www.sainsmart.com/products/genmitsu-4040-pro-semi-assembly-desktop-cnc-machine-for-carving-and-cutting)
has X, Y and Z axes. The nominal XY area covers the 200 × 200 mm reference
travel in R06. This selection covers the reference fixture only.

R06 tested the 1.1h software parser. R15 must identify the actual unit and
verify installed firmware, usable travel, tool and collet compatibility,
workholding and clearance under the operator's approved procedure.
No asset access, machine settings, physical run or full-sheet capability
is established by this decision.

## Completion and next action

R01 closes when the target/fixture matrix has no unresolved choice for the
accepted release scope, ownership of external trials is named, and all excluded
packages are explicitly accounted for in the finish count. It does not need a
physical machine trial now; R15 remains a separate gate.

**R02 is accepted** with evidence in [R02_ACCEPTANCE.md](R02_ACCEPTANCE.md).
**R03 is accepted** with evidence in [R03_ACCEPTANCE.md](R03_ACCEPTANCE.md).
**R04 is accepted** with evidence in [R04_ACCEPTANCE.md](R04_ACCEPTANCE.md).
**R05 is accepted** for the scoped working target; see [R05_ACCEPTANCE.md](R05_ACCEPTANCE.md).
**R06 is accepted** for the user-confirmed GRBL software scope; see [R06_ACCEPTANCE.md](R06_ACCEPTANCE.md).
**R07 is accepted** for local resource scheduling; see [R07_VALIDATION.md](R07_VALIDATION.md).

For R08 and R09 follow the [provider checks](PROVIDERS.md). For R15 use the
[offline comparison](GRBL_DRY_RUN.md) before collecting operator evidence.
R16 requires the workshop owner to coordinate the pilot and retain exceptions
and reconciliation records. Scope confirmation and trial results are separate.
