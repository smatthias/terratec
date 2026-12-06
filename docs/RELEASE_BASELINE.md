# R01 release baseline — local scope ready, integrations pending

Prepared 5 December 2026 on `feature/toolset`. This is the concrete working
baseline for the [18-package finish checklist](FINISH_CHECKLIST.md).
**R01 is In progress, not accepted.** External target choices below are still open;
preparing this document does not accept a vendor, machine or untested platform.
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
| Runtime failure | Existing 5-second native subprocess timeout and current bounded file envelopes | Validate actual timeout/storage/input-failure behavior in R14. Timeout is a guard, not a response-time performance promise; latency/memory budgets need measured fixtures. |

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

## Decisions still required before full R01 acceptance

| Target | Current state | Work blocked until selected |
| --- | --- | --- |
| Additional OS/architecture | Not selected; Ubuntu 22.04/x64 is the established baseline | R13 additional-target verification; no Windows/macOS support claim. |
| Additional interchange format and target application | Working engineering target: R2000 building DXF / LibreCAD 2.2.1.5; R05 scoped acceptance passed, product preference not confirmed | R01 product confirmation remains open; R05 records supported elements, units, export/read-only verification and losses. |
| CNC controller and actual machine | User confirmed GRBL 1.1 software target on 5 December 2026; physical machine unspecified | R06 software scope accepted against pinned 1.1h parser/fixtures; R15 actual machine, limits and qualified operator. |
| Billing provider | User input requested; generic/reference adapter already exists | R08 and its sandbox credentials/mappings. No real invoice issuance is implied. |
| AI provider | User input requested; local producer already exists | R09 real-provider adapter and integration evidence. |
| TerraFlux scenario and receiver commit | Not selected for live physics | R10/R11; pin actual supported units/materials/bodies/result contract before wiring. |
| Supported old-release compatibility window | Retained real releases/records not selected | R12; synthetic schema compatibility is already tested. |
| Resource model and workshop pilot | Named machine/operator calendars, reservation rules and pilot access not fixed | R07/R16; daily sheet capacity planning remains the existing baseline. |
| Runtime performance acceptance | Hardware, fixture sizes and response/memory budgets need measurements | R14; existing hard input/timeout limits are not benchmark results. |

Do not infer a choice from silence or close R01 because defaults were written.
Record supplied choices here, including explicit deferrals and their effect on
release scope. Deferring a package does not make the full 18-package plan complete.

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
Next: **R07**, resource calendars and reservations. Keep R01
In progress and other choice-dependent integration work open as shown above.
