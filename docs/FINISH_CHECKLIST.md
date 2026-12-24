# TerraTec finish checklist — v1 acceptance baseline

Audit: 5 December 2026, `feature/toolset`, source commit `0464706`.

**18 work packages total; 12/18 accepted; 6 remain.**

The [Release milestone](ROADMAP.md#release) tracks R08, R09, R15, R16, R17 and R18.
Their individual acceptance criteria below determine milestone progress.

R02 is **Accepted** for the scoped local workflow; see [R02_ACCEPTANCE.md](R02_ACCEPTANCE.md).
R01 is **Accepted**. The [release baseline](RELEASE_BASELINE.md) records all nine decisions, fixture scope and trial ownership.
This is a finite completion plan, not 18 chat turns or an estimate of
remaining engineering hours. A package can require several implementation batches.
Existing functionality is not being declared absent or reset to zero: the counter
tracks explicit final acceptance, which the previous percentage table did not define.

The inherited overall 95% and milestone percentages are historical planning
estimates. They are not validated remaining-effort estimates. Freeze them until
R01 establishes the acceptance baseline; new regression tests alone do not
increment a milestone unless they close an agreed exit criterion.

## Findings from source, not historical log entries

- Topology-changing repairs already exist: endpoint, move, replace, split and
  removal requests are handled by [constraint-repair.mjs](../shared/constraint-repair.mjs)
  with focused tests such as [wall-split-repair.test.mjs](../shared/wall-split-repair.test.mjs).
  The roadmap's instruction to implement topology repair was stale. Remaining
  geometry acceptance is boundary/stress validation and fixing any resulting defects.
- Wall take-off, shared-construction counting and material costing exist in
  [WALL_TAKEOFF.md](WALL_TAKEOFF.md). They are separate from the native core's
  area/volume/perimeter response; these capabilities must not be conflated.
- Saved project history exists in [project-store.mjs](../server/project-store.mjs)
  and the timeline API. The old README statement that version history was future
  work was stale. Designer undo/redo stacks are separately session-only.
- Latest completed code validation: 863 Node tests, native checks, packaged and
  full production-browser suites passed in Foundation run 47514249763 for
  `59c70ae`; Container run 47514249746 passed. This audit does not rerun them.
- Scheduling currently allocates daily sheet capacity, not machine/operator
  sequences or remaining labour: [WORKSHOP_CALENDARS.md](WORKSHOP_CALENDARS.md).
- Billing has a generic exchange/reference-import contract, not a connected vendor:
  [BILLING_EXCHANGE.md](BILLING_EXCHANGE.md), [BILLING_IMPORT.md](BILLING_IMPORT.md).
- Assisted design has a local proposal producer and reviewed command application;
  its capabilities explicitly report `externalProviderConnected:false` in
  [design-capabilities.mjs](../shared/design-capabilities.mjs).
- TerraFlux parser/render exchange is verified; live physics remains disconnected:
  [NATIVE_VIEWER_ADAPTER.md](NATIVE_VIEWER_ADAPTER.md),
  [SIMULATION_HANDOFF.md](SIMULATION_HANDOFF.md).
- CI verifies Ubuntu 22.04/Linux x64 archive and container delivery. Wider platform
  support and real-controller suitability are not established by that evidence.

## Numbered completion packages

R01–R07 and R10–R14 are **Accepted**; R08–R09 and R15–R18 are **Open**. Dependency numbers identify prerequisites, not task duration.
Where a provider, format or machine is unspecified, R01 must name it before that
implementation starts; arbitrary choices must not silently expand the product scope.

| ID | Milestone / work package | Exit criterion | Depends on / external need |
| --- | --- | --- | --- |
| R01 | Accepted — v1 acceptance baseline | Name supported OS/architecture targets, one additional interchange format, first controller/machine, billing provider, assisted-design provider and supported physics scenario. Record acceptance fixtures, pilot owner and explicit exclusions. | Reviewed 22 December 2026 against 012d3a6 with the Genmitsu 4040-PRO selection. See [R01 evidence](RELEASE_BASELINE.md). R15 and R16 remain open. |
| R02 | Accepted — local workspace and furniture workflows | Shared-design duplicate/edit/delete lifecycle works across rooms; placed designs cannot be orphaned; save/reload, room switches, keyboard and desktop/mobile controls pass an acceptance matrix with no unresolved blocking defects. | Accepted at 663ee9d; Foundation 47539379745 and Container 47539379802 passed. See the R02 acceptance report. |
| R03 | Accepted — solver and geometry boundaries | Exercise supported 3–32-wall rooms, constraints/locks, topology repairs and numerical boundary cases with bounded failure, residual checks, no partial commits and reproducible defect fixtures. | Accepted at 0d85a80; Foundation 47544060932 and Container 47544061052 passed. See [R03_ACCEPTANCE.md](R03_ACCEPTANCE.md). |
| R04 | Accepted — building and quantity acceptance | Independently checked multi-room fixtures reconcile geometry, shared construction, openings, material costs and printed sheets; unsupported geometry stays explicit and rejected inputs do not mutate a project. | Accepted at b1108c0; Foundation 47546290993 and Container 47546290984 passed. See [R04_ACCEPTANCE.md](R04_ACCEPTANCE.md). |
| R05 | Accepted — scoped building DXF/LibreCAD working target | Actual target application reads/writes the agreed scope; units, IDs, supported elements and round-trip loss are tested and documented using independent files. | Accepted at 1faf092; Foundation 47552128600 and Container 47552128661 passed. See [R05_ACCEPTANCE.md](R05_ACCEPTANCE.md). Product target confirmed 22 December 2026. Full BIM support remains outside scope. |
| R06 | Accepted — scoped GRBL software-controller output | For the user-confirmed GRBL 1.1 software target, pin the tested controller build, reference tools/stock/origin and operations; software checks and controller parsing agree on valid/rejected programs and retained source identity. Physical-machine validation remains R15. | Accepted at 4a6292c; Foundation 47668687914 and Container 47668687954 passed. See [R06_ACCEPTANCE.md](R06_ACCEPTANCE.md). The physical machine remains unspecified. |
| R07 | Accepted — local resource scheduling | Save machine/operator calendars and reservations; reject resource conflicts and stale writes; show partial/unschedulable work without invented capacity; verify deterministic replay and recovery. | Accepted at 8391ef8 for one workshop served by one TerraTec process. Existing sheet-capacity snapshots remain supported. See [R07 validation](R07_VALIDATION.md). |
| R08 | Connect Stripe sandbox billing | Verify customer/account/tax mapping and idempotent sandbox handoff; invalid/stale/duplicate responses preserve local records and retries do not duplicate external documents. | Stripe sandbox selected on 19 December 2026; sandbox access and mappings still needed. No live invoice issuance is authorized by this checklist. |
| R09 | Connect OpenAI assisted design | A real provider produces bounded proposals with private credentials kept off the client; timeout, invalid/stale output and refusal paths are handled; existing explicit preview/review/apply/receipt gates remain enforced. | OpenAI selected on 19 December 2026; server API key/model and a real integration test still needed. |
| R10 | Accepted — pinned closed-floor water-storage receiver | Pin an actual receiving-engine version and supported scenario; agree units, physical materials, supported bodies, capability negotiation and required result fields with rejected unsupported inputs. | Accepted at ec038a3 using TerraFlux Physics 8fbe639. See the [receiver scope](R10_VALIDATION.md). |
| R11 | Accepted — source-bound closed-floor physics CLI | Send the scoped TerraTec model through the real receiver, run the chosen scenario, return source-bound results and demonstrate repeatable replay plus failure/cancellation recovery. | Accepted at ec038a3 for the source-checkout CLI. See the [bridge and recovery evidence](R11_VALIDATION.md). |
| R12 | Accepted — stored-data compatibility from pre-R07 | Test genuine retained project/job/customer records and histories across the chosen old/new release boundary; explicit migration preserves IDs and stopped-volume rollback restores the original data. | Accepted for 8777a6c → c40693c using a retained stopped-volume CI backup and a separate old-runtime timeline fixture. See the [compatibility evidence](R12_VALIDATION.md). |
| R13 | Accepted — Ubuntu 22.04 x64 with Node 22 | Each target in R01 installs from its own package, runs native geometry, edits/saves/reloads, exports and restores a backup in a clean environment with recorded evidence. | Accepted at ec30b16 for the single-platform matrix. R17 reruns the package checks on the integrated release source. See [R13 validation](R13_VALIDATION.md). |
| R14 | Accepted — local runtime limits and recovery | Record acceptable project/resource sizes and response budgets; verify memory/runtime limits, malformed input, storage failures and recovery on the accepted deployment configuration; resolve blocking findings. | Accepted at ec30b16 for the single-user Ubuntu 22.04 x64 / Node 22 baseline and bounded fixtures. See the [runtime and fault-recovery drill](R14_VALIDATION.md). |
| R15 | Complete a real-machine dry run | A qualified operator verifies the R06 program on the named machine using the agreed dry-run procedure, records setup and result, and feeds discrepancies back into fixtures/output. | R06; physical machine, operator and their authorization. Software tests cannot replace this gate. |
| R16 | Complete a workshop/business pilot | Run a representative accepted design through scheduling, manufacturing handoff and sandbox billing with recorded exceptions and reconciliation; verify interruption/recovery with actual pilot users. | R04–R08, R14, R15. Pilot owner Matthias Sczepan requires workshop access. |
| R17 | Run integrated release regression | Run the final fixed-source native, Node, source-browser, extracted-package, container, integration and platform acceptance suites; preserve evidence and close all release-blocking defects. | R02–R16; do not substitute scattered historical passes. |
| R18 | Accept and publish the scoped v1 release | Review the R01 acceptance matrix and R17 evidence; publish versioned artifacts, checksums, supported-platform limits, upgrade/rollback instructions and known non-blocking issues; record product acceptance. | R17 and explicit release approval when publication is ready. |

## Boundaries and counting

- The 18 packages comprise one scope package, 14 software/integration/acceptance
  packages (R02–R14 and R17), two external trial packages (R15–R16), and one release
  acceptance package (R18).
- Scope changes require a new R01 review. Any addition, removal or split changes
  the explicit count and must be recorded here; do not keep inventing unnamed
  follow-up batches while reporting a nearly complete product.
- An Open row can contain substantial implemented code. Close it only with its
  named acceptance evidence; record commit, result and remaining exclusions.
- Public multi-user hosting/authentication, every OS/controller/vendor, arbitrary
  BIM support and unrestricted physics are not promised by this finite baseline.
  They require separately scoped work. The existing release-readiness 100% covers
  only the previously completed local Linux delivery scope, not R18 product acceptance.

## Current reporting

Use `node scripts/check-finish-plan.mjs --board` for engineering updates alongside
formal acceptance. Use `--html` for a filterable offline snapshot or `--dashboard`
for structured output. The default JSON stays compatible with existing checks.
The [scope register](RELEASE_BASELINE.md) tracks R01 choices independently.
R08, R09 and R15 require external evidence. R16 waits on R08 and R15, and R17
waits on all of R02 through R16. R18 requires scope and regression review plus
explicit approval to publish.
