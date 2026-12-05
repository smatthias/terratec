# TerraTec progress

Overall: **approximately 95% — inherited planning estimate, not a validated remaining-effort estimate**. The audit found stale gap descriptions and major unclosed integrations. Freeze these percentages until R01 establishes the acceptance baseline in [FINISH_CHECKLIST.md](FINISH_CHECKLIST.md).

**Finish plan: 18 work packages total, 3/18 accepted, 15 remaining.** This counter measures final acceptance, not absence of implemented functionality. A package can span several development batches.

| Milestone | Done | Current capability / improvement | Next step |
| --- | ---: | --- | --- |
| Project foundation | 97% | Shared startup configuration, native-core and storage diagnostics | Broader platform validation |
| Design workspace | 97% | Room/constraint editing and verified source preview with selection, isolation and camera controls | Complete workflow and platform validation |
| Parametric geometry | 93% | Locked points, fixed lengths and parallel/perpendicular wall relationships with bounded solving and schema-9 persistence | Close solver boundary/stress acceptance; topology repairs already exist |
| Building design | 99% | Read-only archived cost verification in UI/CLI with independent priced, missing, zero and blocked compatibility files | Broader building workflow and geometry validation |
| Interiors and furniture | 95% | Shared-design undo/redo across rooms: blocked history recovery, all-placement updates and restart persistence | Shared-design duplication and safe deletion across rooms |
| Drawings and exchange | 93% | Scaled/tiled building sheets and scoped source measurement JSON/CSV | Additional exchange adapters and comparison workflow validation |
| Manufacturing | 96% | Per-panel/face fixture scopes and source-bound printable setup sheets | Controller-specific validation and real-machine dry runs |
| Distributed production | 93% | Portable allocation archives with checksum/replay checks and read-only UI/CLI source comparison | Resource-level scheduling and operational validation |
| Customer and business tools | 89% | Verified empty-store billing recovery with revision checks and exclusive publication | Provider-specific mappings and interoperability validation |
| Assisted design | 95% | Complete local producer/review/application/receipt regression with CLI/UI verification and recorded evidence | Select and integrate a live provider; local browser CI has passed |
| TerraFlux integration | 90% | Verified ZIP/native parser/render checks, source picking, metrics and provenance-bound reports | Native physics capability remains disconnected |
| Release readiness | 100% | Planned local Linux delivery scope verified: checksum/archive recovery, single-origin packaged UI, full production-browser suite and containers | Maintain release regression checks; wider platform coverage remains separate |

Release readiness tracks the planned local Linux archive/container verification scope. Wider product work and additional platforms remain under their respective milestones.

The dated entries below record historical increments; their pending checks and measurements describe those revisions, not the current head. Current native/browser validation is summarized in the latest increments.

This iteration adds a platform archive containing the production frontend, API and native executable. Node.js is required on the target; npm dependencies, Vite and a compiler are not. CI uploads a Linux x64 archive. Other operating systems and Linux distributions remain unverified.

Validation on `feature/toolset` with printable building-sheet snapshots (27 November 2026):

- 471 Node tests passed, with no failures or skips.
- Standalone printable HTML/SVG structure checks passed for A4/A3 portrait/landscape.
- All 5 CMake/CTest checks passed; the native core linked statically.
- Production build and configured bundle budgets passed. The lazy print-preview component and document generator use a 1060 kB total JavaScript allowance; the 195 kB entry and 880 kB initial-load limits are unchanged. Per-chunk and lazy workspace limits are unchanged.
- Release archive creation and extracted-package checks passed: fresh installation, restart, replacement with external data, and offline backup recovery.
- The preceding CI revision passed the production browser suite on Ubuntu 22.04. Tiled output adds a Chromium physical-size and PDF-generation check; verification for this revision is pending. Local browser verification remains unavailable. The system Chromium launcher points to a missing executable, and the Playwright browser download returned HTTP 403 in this environment. No browser workflow pass is claimed for this revision. The suite includes furniture designer, workshop benches and CNC playback checks.

Next verification step: run `npm run test:browser:production` with an installed, working Chromium (install using `npm run test:browser:install`, or set `TERRATEC_CHROMIUM`). Keep development on `feature/toolset`. Then verify preview loading, browser print/Save PDF, HTML downloads and print scale in a browser. This increment adds multi-sheet tiling at the selected scale with 10 mm overlaps, row/column page labels and a 64-page limit. The next increment is startup configuration diagnostics. Browser printing remains unverified; there is no custom PDF renderer. Boundary-line deduplication and linked-opening counts are planning summaries; wall-face areas retain both room-facing surfaces. Shared meshes and material take-offs remain unimplemented. UI browser verification remains pending.

Release follow-up: startup checks and configuration validation. Storage diagnostics now probe writes and validate project files, and unreadable project records return actionable HTTP 422 feedback without being overwritten. Synthetic schema 1–12 fixtures now verify normalization without rewriting source files, explicit-save upgrade preserving IDs and rejected future-version overwrites. Historical release binaries and job/customer cross-version migrations remain unverified.

Startup diagnostics increment (27 November 2026): 471 Node tests and all extracted-package recovery checks passed locally. Corrected a duplicate variable declaration in the new tiled-output browser test; `node --check scripts/browser-smoke.mjs` now passes. Remote browser verification of this revision is pending. Startup validates port/path configuration, runs a bounded native-core sample, checks the production entry and probes storage. Corrupt records warn without preventing recovery. Next: machine-specific manufacturing constraints after CI verification.

Machine-limit increment: 475 Node tests pass, production build and bundle checks pass. Machine settings load in a separate lazy component. Designer budget is 85 kB (actual 83.5 kB); total allowance is 1065 kB (actual 1060.1 kB). Entry and initial limits remain 195/880 kB (actual 193.8/879.9 kB). Browser coverage enables limits, verifies blocked NC export and disables them again. CI verification is pending. The preceding startup/tiled-output revision passed both complete CI runs. Next increment: workshop capacity planning (implemented below).

Workshop capacity increment: 482 Node tests pass, including aggregation, persistence, concurrent/stale saves, corrupt-file protection and API validation. Capacity survives packaged restart, replacement and offline backup recovery. A lazy capacity panel adds a 1070 kB total bundle allowance (actual 1066.5 kB); entry, initial, designer and other limits remain unchanged. Browser coverage saves/reloads limits, previews an assignment and releases capacity after completion. CI verification is pending; the preceding machine-limit revision passed both CI runs. Capacity is advisory and buckets whole sheet counts by due date; it is not a working-calendar or machining-time scheduler. Next increment: billing exchange.

Billing exchange increment: 487 Node tests pass, including saved-snapshot integrity, exact reconciliation, currency handling, profile/edging rounding, repeat exports and CSV formula protection. A lazy panel exports accepted saved quotes; unsaved form changes are excluded. Export keys survive job-backup restoration by using the preserved quote UUID. The generic v1 adapter contract is documented in BILLING_EXCHANGE.md. No invoice, tax or payment record is created. Total JavaScript allowance is 1078 kB (1070 kB before); actual total 1074.8 kB before final build. Initial/entry limits remain unchanged. Browser download verification is pending; the preceding capacity revision passed both CI runs. Next increment: structured assisted-design commands.

Structured-command increment: 493 Node tests pass, including atomic swaps, failure isolation, stale/tampered preview rejection, strict input limits, active-room isolation, locked shells and one-step undo/redo. The command panel is lazy; no language model or external service is connected. Production build passes with entry 194.5 kB and initial 880.6 kB. Initial allowance is 882 kB (880 kB before); entry remains 195 kB. Total allowance is 1085 kB (1078 kB before), actual 1081.8 kB. Browser coverage previews without mutation, rejects stale application and checks exported model state across undo/redo. Remote CI verification is pending; the preceding billing revision passed both full CI runs. Next increment: TerraFlux model exchange contract.

TerraFlux contract increment: PR #3 was confirmed merged into main at 1a5093b; development stays on feature/toolset. This increment adds TerraTec-side geometry exchange only. 499 Node tests pass, covering transformed world coordinates, polygon winding, opening cutouts, scoped links, placed-design metre conversion and tamper rejection. Build, bundle and package recovery checks pass. Lazy export/verifier UI adds a 1090 kB total allowance (1085 kB before); actual 1087.6 kB, entry 194.8 kB, initial 880.9 kB. Entry/initial ceilings remain 195/882 kB. Browser export/read-only verification tests are pending CI. No TerraFlux receiver or simulation is connected. Next increment: receiver adapter fixtures and compatibility checks.

Reference receiver increment: 504 Node tests pass. Frozen v1 fixtures check triangle counts, transformed bounds and normals independently of current export generation. Reference conversion verifies source integrity, triangulates surface apertures and furniture bounds, preserves scoped links and supports explicit rigid placement; overlapping rooms require opt-in. Browser/CLI checks remain local and do not connect a physics engine. Production build and packaged recovery pass. Total bundle allowance is 1095 kB (1090 kB before), actual 1092.4 kB; entry 194.8 kB and initial 881.0 kB remain within unchanged ceilings. Production browser CI is pending. Next increment: receiver scene preview and placement controls.

Receiver-preview increment: 508 Node tests pass, including mesh topology/normals, camera framing, large-offset precision and geometry/material disposal. The lazy isolated 3D preview supports explicit X/Y/Z/yaw, fit, ceilings and wireframe; invalid placement retains the last valid scene. Preview settings do not change the project or file. Production build and packaged recovery checks pass. Total bundle allowance is 1105 kB (1095 kB before), actual 1098.4 kB; entry/initial remain 194.8/881.0 kB within unchanged ceilings. Browser rendering, placement, rejection and workspace-isolation checks are pending CI. Live simulation remains disconnected. Next increment: material mapping and simulation handoff validation.

Material-handoff increment: 513 Node tests pass, including explicit physical-value validation, reference binding, missing mappings, geometry acknowledgements, scoped overrides and mixed-material designs. Export revalidates source geometry and mappings, includes the original model, and infers no mass. Production build and packaged recovery pass. The lazy panel raises the total budget to 1115 kB (1105 kB before); measured 1107.1 kB before final source-model inclusion. Entry/initial remain within unchanged limits. Browser blocked/valid handoff download checks are pending CI. Live simulation is disconnected; solver-specific material acceptance remains pending. Next increment: read-only round-trip handoff verification.

Handoff-verification increment: 519 Node tests pass, including frozen legacy compatibility, whole-payload checksums, derived-data reconstruction, strict checksum policy, tamper rejection, placement/overlap and read-only CLI checks. UI verification never imports model or mapping data and distinguishes archived-model hashes. New v1 exports gain an optional-compatible checksum field; old v1 files remain derived-only unless strict policy is selected. Build and package recovery checks pass. Total 1110.7 kB is within the unchanged 1115 kB allowance; entry/initial limits remain unchanged. Browser new/legacy/strict/tampered file checks are pending CI. Engine acceptance and live simulation remain disconnected. Next increment: receiving-engine capability checks and adapter wiring.

Native-adapter increment: inspected the receiving code and selected TerraFlux Engine's native scene-v2/OBJ loader at pinned commit 1ce82c3; weather/grid Physics scenarios are a separate interface. The exported fixture was accepted by the actual pinned C++ scene and OBJ parsers: 28 triangles, bounds and normals matched. Other repository worktrees were read-only; the harness builds archived committed sources in a temporary directory. 522 Node tests pass. Browser bundle ZIP/CRC checks are pending CI. Build and package recovery pass. Total budget is 1125 kB (1115 kB before), actual 1117.4 kB; initial/entry limits unchanged. Physical materials remain sidecar data and live simulation is disconnected. Full viewer rendering is not yet verified. Next increment: native rendering smoke checks and solver capability negotiation.

Native-render increment: pinned engine built and actually rendered the exported 28-triangle fixture through GLFW Null/OSMesa on llvmpipe OpenGL 4.5 core. Direct/offscreen modes each produced 3,838 visible OBJ pixels; the 1280×800 offscreen target had no fallback or resize failures. A repeatable checker, strict evidence parser and measured reference report are included. Xvfb was blocked by Unix socket restrictions; desktop/hardware graphics is not claimed. The test-only context bootstrapper selects the supported headless backend, retaining core 4.3+ while disabling OSMesa's unsupported forward-compat bit; renderer/pixel functions are not replaced. Capability requirements block unsupported physical simulation and treat rendering as per-device runtime validation. 526 Node tests, build, bundle and package recovery pass locally; browser gating checks are pending CI. Total 1119.4 kB remains within the unchanged 1125 kB allowance. Live physics stays disconnected. Next increment: native resource-budget and source-element traceability checks.

- Native adapte…17369 tokens truncated…rall remains approximately 93%.
Next: confirm container CI and document operational deployment/recovery validation.

Container validation follow-up: both Container checks runs for implementation
commit `4e7c075` passed. The real image built successfully and ran with the node
user/read-only root; native API and saved project/customer/job/quote/calendar/
allocation/billing records survived restart and container replacement using the
same named volume. Compose configuration validation also passed in CI. Docker
remains unavailable locally; these are remote Linux-runner results.
Next: container volume backup and restore validation.


### Independent container volume recovery

The container smoke test now freezes writers and copies the full data volume to
a separate backup volume with byte-level SHA-256 manifest comparison. It deletes
the original, restores into an empty new volume, rejects nonempty destinations
without mutation, checks saved records and restarts the restored application.
Container checks run 47357232423 passed for ea06f3b, including independent
restore after original-volume deletion and restored-container restart. All 805
local Node tests pass. Release readiness advances from 90% to 91%; overall
remains approximately 93%. The earlier browser workflow has an Export JSON
download timeout in design-proposal verification, so full release validation
remains open. Next: fix the browser export timeout, then add an off-host backup
archive and restore runbook.


### Browser export burst stability

The smoke harness now tracks actual download events and paces repeated project
snapshots and shared export helpers, leaving headroom below Chromium's ten
downloads per second renderer burst limit. Real downloaded JSON remains the
source for mutation assertions; no export checks were replaced with internal
state access. Twelve consecutive project exports exercise repeated downloads.
Failures now include the editor status, button state and page errors, and click
and download promises are handled together. Both Foundation checks runs
47363057373 and 47363043776 passed for f58cee1, including the complete production
browser workflow and twelve-export regression. Container checks run 47363057413
also passed. Release readiness advances from 91% to 92%; the equal-weight rounded
roadmap estimate advances from 93% to 94%. These are planning estimates, not test
coverage or a public deployment readiness guarantee.

Chromium reference: `LocalFrame::ShouldThrottleDownload` in
https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/frame/local_frame.cc.
The earlier timeout was intermittent; pacing removes the harness's burst-limit
exposure while preserving actual browser download assertions.

Next: off-host container backup archives and a restore runbook.


### Portable container volume archives

Added a dependency-free offline volume archive CLI for export, verification and
restore, with bounded expansion, path validation, file/list checksums, empty-target
protection and staged publication. The runbook covers writer shutdown, private
archive creation, verification, transfer to an operator-selected host, recovery
with the matching image and a Compose override, diagnostics and rollback.
Container CI now restores a host archive after deleting all source volumes and
checks truncated/nonempty rejection and restart retention. Both Container checks
runs 47365509229 and 47365497535 passed for 84dc0fe, including the recovery Compose
mount-selection check. All 812 Node tests passed in the image build, including
seven archive tests. Full browser CI remains in progress; frontend code is
unchanged by this archive work. Release readiness advances from 92% to 93%; the
rounded overall roadmap estimate remains 94%. Off-host transfers are manual;
no destination account or scheduled transfer has been configured.

Next: backup inventory and retention controls.

### Backup inventory and retention

Added archive inventory and explicit keep-count retention with a read-only dry
run by default. Eligible UTC-named archives are verified before selection;
corruption, links, partial/unrecognized files and bad companions are protected.
Apply is bound to the reviewed inventory hash, coordinates with an exclusive
retention lock, rechecks candidates and keeps at least one verified backup.
Documentation covers plan review, paused external writers and interrupted
cleanup. Container smoke now exercises the runtime CLI against synthetic data.
Both Container checks runs 47367365090 and 47367348367 passed for 26cd050,
including non-root runtime inventory, dry-run and reviewed retention, archive
recovery and restart checks. All 820 Node tests passed locally and in the image
build, including eight retention tests. Current full browser CI remains in
progress; frontend code is unchanged. Release readiness advances from 93% to 94%;
the rounded overall roadmap estimate remains 94%. No user backup directory was
pruned during implementation; deletion tests use isolated synthetic fixtures.

Next: a repeatable restore-drill command with a saved health report.

### Repeatable restore-drill health reports

Added a restore-drill CLI that verifies an archive, restores into disposable
storage, runs startup/storage and loopback HTTP/native/static checks, reads
recognized records with existing validators, tests restart, verifies source/copy
integrity and cleans up before publishing a private report. Reports bind results
to archive and runtime-file hashes, preserve failures and never overwrite an
existing report. Container smoke covers success/failure, temporary cleanup and
preservation of configured live data. Both Container checks runs 47369709628 and
47369695023 passed for 59ec898, including passing/failed drill reports, cleanup,
source/live-data preservation, archive recovery and retention. All 828 Node tests
passed locally and in the image build, including eight restore-drill tests.
Current full browser CI remains in progress; frontend code is unchanged. Release
readiness advances from 94% to 95%; the rounded overall roadmap estimate remains
94%. These are planning estimates, not coverage or recovery certification.

Next: link restore-drill reports to backup inventory.

### Restore-drill links in backup inventory

Inventory can now read an optional reports directory, validate report consistency
and match archive hashes/totals to observed restore-drill claims. It exposes the
latest result, last passing result, runtime fingerprints and ignored/unmatched
reports. Later failures remain visible; incomplete passing claims are ignored.
Matching is read-only and does not change retention. Container smoke indexes
actual passing/failed drill reports and rejects an incomplete claim.
Both Container checks runs 47374066232 and 47374049448 passed for b00448d,
including real passing/failed report matching, incomplete-claim rejection,
restore drills, archive recovery and retention. All 836 Node tests passed
locally and in the image build, including eight report-index tests. Current
full browser CI remains in progress; frontend code is unchanged. Release
readiness advances from 95% to 96%; the rounded overall roadmap estimate remains
94%. Report claims remain unsigned and do not change retention behavior.

Next: optional retention protection for a backup with a matching passed drill.


### Optional drill-protected retention

Added explicit preserve-drilled retention that keeps the normal newest-count
set plus the newest verified archive with a matching historical pass, if needed.
No matching evidence blocks planning/apply. Policy options and the direct-entry
report-directory snapshot bind the reviewed plan; reports and backups must use
separate trees. Default retention stays unchanged. Unit/runtime cases cover
extra-copy preservation, stale report rejection and missing-evidence blocking.
Both Container checks runs 47377858281 and 47377843330 and both Foundation checks
runs 47377858370 and 47377843338 passed for 2f6c49f, including browser validation.
All 844 Node tests passed. Release readiness advances from 96% to 97%; overall
remains approximately 94%. No user backup directory was pruned; validation used
isolated synthetic fixtures.


### Recovery tools in extracted release packages

Release archives now include a standalone RECOVERY.md guide linked from INSTALL.
Package smoke will invoke the extracted archive/drill/inventory/protected-retention
CLIs from outside the application directory, without npm installation or a source
checkout at the install location. Both Foundation runs 47396759365 and
47396744512 passed the extracted-package checks for 420ec25, and both Container
runs 47396759413 and 47396744616 passed runtime recovery/protection checks. All
844 Node tests passed in CI. Current full browser jobs remain in progress;
frontend source is unchanged. Release readiness advances from 97% to 98%; the
rounded overall roadmap estimate remains 94%. Package evidence includes the
included guide, archive verification, saved drill report, inventory link and
reviewed protected deletion of only a synthetic middle archive.

Next: release archive checksums verified before extraction.


### Release archive checksums before extraction

Release packaging generates a SHA-256 companion, independent Node verifier and
pre-extraction VERIFY.txt, all included in CI release artifacts. Package smoke
verifies before each tar extraction and proves tampered, missing-checksum and
wrong-filename inputs leave a target empty. Unit coverage includes streaming,
malformed records, links and nonblocking rejection of special files. Checksums
are byte-integrity evidence, not signatures or archive-content safety checks.
Both Foundation runs 47400531237 and 47400514696 passed checksum generation,
standalone verification and package checks for 63ba538. Both Container runs
47400531548 and 47400514688 passed with all 852 Node tests. Malformed/tampered
archive inputs were rejected before extraction with the target remaining empty.
Current full browser jobs remain in progress; frontend source is unchanged.
Release readiness advances from 98% to 99%; the rounded overall estimate remains
94%. Checksums remain unsigned byte-agreement evidence.

Next: browser smoke against the extracted package's own server.


### Browser smoke against the extracted release server

Added a checksum-verified extracted-package browser test with a single packaged
server, external temporary data and fresh browser contexts. It checks native
geometry, project save/load, lazy furniture-design creation, JSON export,
persistence after process restart, local built assets and responsive screenshots.
External HTTP origins and browser/asset errors fail the test. Foundation CI runs
this focused check after browser installation, alongside the broader existing
production-source suite. Evidence is in package-browser.json and screenshots.
The local workspace lacks Chromium; runtime browser validation uses CI.

The first packaged-browser run exercised the UI successfully but rejected an
external Google Fonts stylesheet. DM Sans is now pinned as a build dependency
and bundled as local WOFF2 assets; its OFL notice ships in dist/fonts. The browser
check requires a packaged font request and retains its external-origin block.

Font packaging exposed a bundle-report issue: non-JavaScript manifest assets had
been counted as JavaScript. The report now separates asset types, preserves all
existing JS limits and applies a 60 kB local-font allowance (55.2 kB measured).
Production static serving includes WOFF2 MIME and readable license text.


Packaged-browser and local-font completion: both Foundation runs 47408452245 and
47408440395 passed for 65252f5, including packaged and full production-browser
suites, 852 Node tests, native checks, build budgets, checksums and extracted
recovery. Both Container runs 47408452220 and 47408440471 passed. The new browser
case exercised real geometry/save/load, lazy furniture creation, JSON export and
fresh-context persistence after restart, with local WOFF2 loading and zero
external HTTP origins. Desktop/mobile screenshots and package-browser.json are
in CI artifacts. Release readiness advances from 99% to 100% for the planned
local Linux delivery scope; overall remains approximately 94%. Additional
platforms and the other product milestones remain independently scoped.

Next: complete furniture editing → room placement → save/reload verification.


### Furniture editing and placement workflow

The packaged browser check now edits a carcass part/name/material, places the
design, applies room transforms, verifies atomic rejection of an invalid move,
resizes a linked design and rejects an out-of-room design edit. It then checks
the entire saved project through JSON export and a fresh-context reload after
server restart. Placed-design apply feedback names the actual item type.
Packaged-browser verification passed for 1f99f79 in Foundation run 47414596519.
The initial part selector also matched machining features; the corrected selector
targets part headers. All 852 Node tests, native checks, build budgets and extracted
package recovery passed. Both Container runs 47414596484 and 47414579023 passed.
Interiors and furniture advances from 88% to 90%; overall remains approximately
94%. Foundation run 47414596519 passed the full production-browser regression
and all remaining checks for 1f99f79.

Next: multi-room placement and linked-design updates.


### Multi-room shared furniture designs

The designer now counts placements across all rooms and explains that edits
update every copy. Deletion feedback covers the whole project. Room validation
errors identify the affected room and its ID, including an inactive room that
rejects a shared resize. Shared validation remains atomic.

Three new model regressions cover shared resizing with independent transforms,
inactive-room rejection without mutation, JSON round trips and deletion after
removing placements room by room. The extracted-package browser workflow now
places the same design in two rooms, checks the count and deletion guard,
resizes both copies, rejects a change that only the inactive room cannot fit,
and checks both rooms again after saving and restarting the server.
Local Node validation: 855 passing tests. The packaged browser workflow passed
in Foundation run 47417201320 for 04ccb36. The room selector now has an explicit
accessible name. Interiors and furniture advances from 90% to 91%; the rounded
overall roadmap estimate remains 94%. Foundation run 47417201320 also passed
the full production-browser suite, native checks, all 855 Node tests, bundle
budgets and extracted-package recovery. Container run 47417201247 passed.

Next: cross-room furniture copy/move workflow validation.


### Cross-room furniture clipboard workflow

Paste now resolves shared-design dimensions from the current project before
searching for free space. A session clipboard copied before a design edit can no
longer choose space using its stale footprint; missing destination designs are
rejected before placement. The clipboard and destination remain unchanged on
failure. Copy and cut retain their existing naming and fresh-ID behavior.

New model regressions exercise stale-design free-space search, unavailable
designs, too-low destinations, cross-room cut/paste, independent room undo/redo
and JSON persistence. The packaged browser workflow copies before a linked
resize, rejects paste in a low room, retries in another room, and checks copy,
cut/paste move, per-room undo/redo and complete restart persistence. Cut and paste
remain separate room edits; undo applies to the active room.
Local Node validation: 857 passing tests. The packaged browser workflow passed
in Foundation run 47508474252 for 60c117d, including restart persistence of the
complete moved/copied project. Interiors and furniture advances from 91% to 92%;
the equal-weight milestone mean is 94.5%, rounded to an overall estimate of 95%
(previously 94%). Foundation run 47508474252 also passed the full production-
browser suite, native checks, all 857 Node tests, bundle budgets and extracted-
package recovery. Container run 47508474251 passed.

Next: mixed cabinet/design group transfers and Plan placement.


### Mixed furniture groups and Plan placement

New model regressions verify cabinet/design group translation, rotations, names
and design links at a snapped Plan point, boundary rejection and an internally
overlapping mixed group after a linked design grows. Inputs remain unchanged.

The packaged browser check adds a cabinet through a real Plan click, copies the
mixed three-item group into another room, rejects an out-of-room click, cancels
with Escape, retries successfully, verifies rigid offsets and per-room undo/redo,
and checks the entire group after save/restart. No application behavior change
was needed for these cases. All 859 Node tests passed locally and in CI.
Foundation run 47509456979 passed the packaged browser workflow for e0d9778,
including the real Plan clicks and mixed-room save/restart verification. Native
checks, build budgets and extracted-package recovery passed. Foundation run
47509456979 also passed the full production-browser suite; Container run
47509456963 passed. Interiors and furniture advances from 92% to 93%; the overall
estimate remains 95%.

Next: mixed-group rotation and collision recovery.


### Mixed-group rotation and collision recovery

Two new model regressions cover mixed cabinet/design quarter turns, obstacle and
wall rejection, inverse turns, design-link preservation, history recovery and
JSON persistence. A rejected rotation does not mutate its room or create a
history entry.

The packaged browser workflow adds a real obstacle, excludes it with a Plan
Ctrl-click, rejects a rotation into it, verifies that undo removes the obstacle
rather than a phantom rotation, exercises obstacle redo/undo, retries the mixed
group rotation, checks the quarter-turn coordinates and retained IDs/links, then
checks rotation undo/redo and the rotated room after save/restart. Application
behavior is unchanged. All 861 Node tests pass locally and in CI. The packaged
browser workflow passed in Foundation run 47510218699 for 4149ddb, including
collision rejection without an undo entry, obstacle recovery, valid rotation,
undo/redo and rotated-room save/restart verification. Interiors and furniture
advances from 93% to 94%; overall remains approximately 95%. Foundation run
47510218699 passed the full production-browser regression, native checks, all
861 Node tests, build budgets and extracted-package recovery. Container run
47510218693 passed.

Next: shared-design edit undo/redo across rooms.


### Shared-design history across rooms

New model regressions exercise undo and redo with linked placements in multiple
rooms. Either direction can be rejected by an inactive room; project data and
the history cursor stay unchanged so the exact step remains available after
repairing that room.

The packaged browser workflow edits a shared design, checks every placement,
travels history after room switches, blocks both undo and redo through another
room's height, repairs the room and retries the same step. It verifies complete
snapshot equality after retry and save/restart, and confirms that fresh-session
designer history starts empty. History remains session-only. No application
behavior change was required. All 863 Node tests pass locally and in CI.
Foundation run 47514249763 passed the packaged browser workflow for 59c70ae,
including both blocked history directions, same-step retry, all-room propagation,
save/restart and fresh-session history checks. Interiors and furniture advances
from 94% to 95%; overall remains approximately 95%. Foundation run 47514249763
also passed the full production-browser regression, native checks, all 863 Node
tests, build budgets and extracted-package recovery. Container run 47514249746
passed.

Next: shared-design duplication and safe deletion across rooms.


### Finish-count audit — 5 December 2026

Added the proposed 18-package finish checklist with exit criteria, dependencies,
external gates and evidence references. Corrected stale solver/provider follow-ups;
no milestone percentage advances for this documentation audit. The percentages
remain historical estimates until the acceptance baseline is fixed. Next: R01.


### R01 concrete baseline — in progress

Prepared RELEASE_BASELINE.md and a validated three-room/two-design acceptance
fixture for the local workflow. Ubuntu 22.04/x64 and the locked Chromium tests
remain the established delivery baseline. Machine/controller and billing/AI
provider targets were requested; other wider target choices remain explicitly
open. R01 is not accepted; the finish counter stays 0/18 and percentages stay
frozen. Next independent work: R02 duplication/edit isolation and safe deletion.


### R02 local lifecycle acceptance — in progress

Added fixture-based model checks and a separate packaged-browser lifecycle
module. The UI creates a real duplicate, checks private IDs and independent
edits, places it, blocks original deletion while either room still refers to it,
cancels deletion confirmation on design switch, removes references and deletes
only the original. It then edits the surviving duplicate by keyboard at a narrow
viewport, saves and reloads through a fresh browser context after process restart.
The imported fixture keeps this case isolated from earlier smoke scenarios.
No application change was needed yet. Acceptance pending CI; percentages frozen.


### R02 accepted — local workspace/furniture lifecycle

Foundation run 47539379745 passed for 663ee9d: 865 Node tests, native checks,
build budgets, extracted-package recovery, fixture-based packaged UI lifecycle
and the full production-browser regression. Container run 47539379802 passed.
R02_ACCEPTANCE.md maps each scoped exit criterion to retained evidence, including
real UI duplication, independent editing, last inactive reference deletion guard,
confirmation reset, narrow keyboard controls and restart persistence. R02 is
accepted: 1/18 packages complete, 17 remain. R01 remains in progress; milestone
percentages stay frozen. Next: R03 solver/geometry boundary acceptance.


### R03 solver and geometry boundaries — in progress

Boundary acceptance found that local turn checks admitted a self-intersecting
star and a double-wound square. JavaScript and native validation now require
every non-endpoint vertex to lie strictly inside each directed edge's half-plane.
Both also use a 1e-9 m span margin to avoid rejecting a translated 0.1 m room due
to subtraction roundoff. Hard coordinate and dimension input limits are unchanged.

Frozen vectors preserve both defects and numerical limits. A deterministic
90-case matrix covers all 3–32 wall counts at three scales with analytic native
quantities, locked-point length edits and residual checks. Further cases cover
64/65 constraints, wall-count overflow/underflow, topology limits, invalid floats
and bounded 256-iteration infeasibility. The packaged browser imports a 32-wall
room, calculates native metrics, rejects the star without replacing the project,
then saves and reloads after process restart. Acceptance pending CI; scores frozen.


### R03 accepted — bounded solver and geometry

The star/double-wound-ring rejection and translated minimum-span corrections
passed Foundation run 47544060932 at 0d85a80: 8 native checks, all 871 Node tests,
build budgets, extracted-package recovery, maximum-wall UI/native acceptance
and the full production-browser regression. Container run 47544061052 passed.
R03_ACCEPTANCE.md records the deterministic 90-case geometry/constraint matrix,
frozen rejection vectors, count bounds, diagnostics and preserved atomicity.
R03 is accepted: 2/18 complete, 16 remain. Percentages stay frozen and R01 stays
in progress. Next: R04 building and quantity acceptance.


### R04 independent building/quantity acceptance — in progress

Added a hand-specified three-room fixture with partial adjacency, unequal
heights, an explicit shared door, exposed windows and a rotated separate room.
Independent expectations distinguish 98.4 m² finish faces from 96.2 m² unique
construction net area, verify mixed material volumes/waste and EUR 655.85, and
require five physical A4 portrait sheets at 1:20 with 10 mm overlap.

Model checks cover missing/zero rates, conflicting shared profiles, unlinked
voids, overlaps, active-room/order invariance and read-only reports. The packaged
UI case enters actual profiles/rates, downloads JSON/CSV and HTML sheets, renders
PDF output, checks per-room native geometry and reloads after process restart.
Acceptance pending CI; counts and percentages unchanged.

R04's first packaged run reached the correct EUR 655.85 estimate but the rapid
CSV export burst hit Chromium's download throttling. The packaged harness now
uses the same five-per-1100-ms download pacing policy as the existing source
browser suite; exports still use real controls and download streams. Application
calculation/export code is unchanged. R04 remains pending the corrected CI run.


### R04 accepted — independent building/quantity and print acceptance

Corrected Foundation run 47546290993 passed at b1108c0: 876 Node tests, 8 native
checks, build budgets, package recovery, real UI cost/report inputs and exports,
physical sheet/PDF checks, restart persistence and the full production-browser
suite. Container run 47546290984 passed. Artifact 15943816775 retains the R04
evidence; independent PDF inspection confirms 5 A4 pages within the stated
physical tolerance. R04_ACCEPTANCE.md maps the independent hand calculations
and blocked/zero/missing cases to their evidence.

R04 is accepted: 3/18 complete, 15 remain. No percentage increases; R01 remains
in progress. Next: R05 format/target selection (requested) and adapter work.


### R05 working adapter — building DXF / LibreCAD

Selected a bounded engineering target for continued R05 work: planar R2000
DXF building reference drawings with millimetre/north-up coordinates, explicit
source IDs and documented losses; separate from existing panel/CAM DXF. Added
a lazy export/read-only comparison UI, deterministic container template, negative
checks and independently resaved fixture. Local ezdxf audit/read/write passes
with zero errors/fixes. Actual LibreCAD PDF conversion uses the browser download
in CI; no consumer pass is claimed yet. R01 product target choices stay open.

The DXF widget has its own 35 kB lazy budget; existing entry/initial/base and
other lazy budgets remain unchanged. Runtime delivery still requires Node/native
only; Python/ezdxf/LibreCAD are test-only consumers. Counts/scores remain frozen
pending actual consumer and complete CI acceptance.

R05's first actual-consumer run exposed Ubuntu 22.04's LibreCAD 2.1.3 package,
which opens the GUI instead of providing the documented console converter. The
test target is now the official LibreCAD 2.2.1.5 x86_64 AppImage, verified against
the release SHA-256 and exact size before extraction/execution. No FUSE or system
installation is needed. UI/independent roundtrip passed; R05 stays unaccepted
until the corrected actual-consumer test succeeds.

The pinned AppImage's console mode was confirmed locally, but its bundled Qt
provides XCB rather than the offscreen plugin. CI therefore uses a private Xvfb
display for the real converter; no entity/parser/painter behavior is substituted.
The pinned AppImage is downloaded and checksum-verified successfully. Actual
render acceptance remains pending the corrected CI run.

## R05 accepted — 5 December 2026

Corrected source `1faf092` passed Foundation 47552128600 and Container
47552128661. Actual LibreCAD 2.2.1.5 rendered the browser-downloaded DXF and
ezdxf-resaved copy at the expected scale; retained artifact 15947025050 records
zero independent audit errors/fixes and both nonblank PDFs. See
[R05_ACCEPTANCE.md](R05_ACCEPTANCE.md). This supersedes the pending notes above.
Checklist: 4/18 accepted, 14 remain; percentage estimates remain frozen.
Next: R06 controller/machine target and supported output validation. R01 choices
remain open; the CAD engineering target is not recorded as user-confirmed.
