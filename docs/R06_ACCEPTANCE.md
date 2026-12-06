# R06 — GRBL software-controller acceptance

Status: **Accepted for the user-confirmed GRBL software-controller scope.**
Tested TerraTec source: `4a6292cda5a0a2618d36833d820d801980fa9b2c`.
User-confirmed target: **GRBL 1.1 software output**. Tested receiver: GRBL 1.1h,
commit `40eb439bf2afc4c6f3003836c396e183ba72c45b`, using the pinned upstream
host validator at `9bdd1654c7eb6cacf03e35340b38c962bcebe013`.
The physical-machine target remains open for R15. No cutting is certified here.

## Scope and evidence

| Criterion | Evidence |
| --- | --- |
| Pinned receiver | Exact archive checksums/byte sizes are in [consumer-v1.json](../fixtures/controller-grbl/consumer-v1.json). Preparation verifies both before extraction/build. Firmware parser, protocol and motion source remain unchanged. |
| Stock/tools/origin | [design-v1.json](../fixtures/controller-grbl/design-v1.json): 100×100×18 mm panel; G54 corner/top zero; 5 mm clearance; 5 mm drill and 6 mm pocket/profile tools; 200×200 mm reference travel and 10 mm XY setup offsets. Tool defaults and reference limits are retained in the code and source fixture. |
| Supported operations | Peck drilling, helical bore, rectangular pocket, outside profile with tabs, face-B flip and manual tool changes. Edge/horizontal drilling and automatic tool changes are outside the accepted GRBL output scope. |
| Actual receiving parser | 24 emitted programs: mm/inch × native/linearized arcs × plain/numbered blocks × A/B/combined programs. Upstream GRBL `$C` check mode must reach program end without errors. |
| Coordinates and inherited state | Every planned endpoint appears in order in the actual parser's reported mm positions within 0.004 mm. An independent expectation checks the face-B approach at X20/Y70/Z1. Hostile initial modes/offsets are supplied; first clearance Z must be 5 mm after startup resets. |
| Controller rejection | Actual upstream parser rejects M6, G90.1, conflicting units, missing feed, invalid arc radius and line-buffer overflow. |
| Software setup rejection | Invalid stock/travel, feed and fixture conflicts block export. Existing machine-setup compatibility vectors and regression suites remain included. |
| Source identity | Frozen fixture SHA-256 `6957ef2eb88b3ba8604952970f1aca1b0172f01aead27281cb3dbcbbefb6043c`. Each retained case records normalized-source, actual NC and wrapped check-input hashes. The fixture is checked unchanged after the run. |
| Startup defect correction | GRBL export stops spindle/coolant, selects G54, declares modes, cancels dynamic tool offset and clears G92 before the first Z move. G54 stored offsets are not written. The old synthetic startup reaches -55 mm instead of -15 mm; focused regression covers both export entry points and units/numbering combinations. |

## Consumer boundaries

The host validator changes initialize default EEPROM/settings/parser/planner and
report parser positions after successful blocks. `-fcommon` supports legacy host
AVR stub globals on current GCC. These are host-only adaptations; they do not
replace the controller parser or simulate acceptance results. GPL upstream code
is downloaded for testing and is not included in the TerraTec runtime release.

Check mode validates syntax, controller rejection and parsed endpoints. It does
not execute manual-tool-change stops, spindle acceleration, step timing or real
machine motion. Default host EEPROM settings are not a physical router setup;
reference rates/RPM are not recommended cutting parameters or measured output.
Endpoint checks do not certify every intermediate arc sample. Machine-specific
travel/origin/tool lengths, spindle mapping, fixtures/holders, face flipping,
manual zeroing and safe dry-run procedures require R15 and the named operator.
Source hashes bind reports to bytes; they do not authenticate authorship.

See [R06_CONTROLLER.md](R06_CONTROLLER.md) for reproduction and
[MACHINE_SETUP.md](MACHINE_SETUP.md#grbl-startup-work-frame) for G54/G92 behavior.

## Fixed-source CI evidence

Foundation [47668687914](https://github.com/smatthias/terratec/actions/runs/47668687914)
and Container [47668687954](https://github.com/smatthias/terratec/actions/runs/47668687954)
passed for that source: 882 Node tests, native checks, build budgets, package
recovery, independent GRBL/LibreCAD consumers, packaged UI and full production
browser regression. Retained artifact **15996565109** (`workspace-screenshots`)
contains all 24 `.export.nc` files, wrapped inputs, consumer logs and
`grbl-controller/report.json` with status `passed`. Independent inspection of
that artifact confirms the source hash and verified upstream archive checksums.
Firmware parser SHA-256 is
`4e63c9f837cc2a79746e45eb2ec6f69beed083cdcbceb5a06bc72d3dfe6f36b8`.
The six actual controller errors are 20, 20, 21, 22, 33 and 11 respectively.

The user selected a software target; no physical-machine acceptance is inferred.
R15 retains its separate machine/operator gate. Checklist: **5/18 accepted;
13 remain**. Historical percentage estimates stay frozen. Next: R07 resource
calendars, reservations and conflict handling.
