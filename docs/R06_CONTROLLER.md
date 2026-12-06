# R06 — controller output validation

Status: **In progress; not accepted.** The user confirmed **GRBL 1.1 as the
software target** on 5 December 2026. The existing GRBL post is the baseline;
1.1h is the pinned upstream source reviewed below. No physical machine has been
confirmed. Other R01 product choices remain open.

## Startup defect and correction

The prior GRBL startup selected units, absolute XYZ, XY plane and feed mode but
inherited the active work frame, G92 temporary offset and dynamic tool length.
Its first Z move also preceded its first spindle stop. The post now explicitly
stops spindle/coolant, selects G54, cancels tool-length compensation and clears
G92 before the first clearance move. It declares incremental arc centres and
cancels cutter compensation/canned motion. Stored work offsets are not modified.

A regression models a deliberately altered initial controller state: G55,
inches, incremental distance, XZ plane, inverse-time feed, nonzero temporary and
tool offsets, and running spindle/coolant. Both single-face and combined export,
with millimetres/inches and line numbering on/off, reach the expected first
G54-relative Z and preserve the source design. The old startup reaches -55 mm
instead of the expected -15 mm in this synthetic setup. This small startup model
is a focused regression, not an independent GRBL interpreter or simulator.

[Machine setup instructions](MACHINE_SETUP.md#grbl-startup-work-frame) explain
that G54 must be physically established and verified. G92-only zeroing at startup
is intentionally cleared. Manual tool-change zeroing remains an operator step.

## Upstream command reference

Reviewed the actual GRBL 1.1h source at commit
`40eb439bf2afc4c6f3003836c396e183ba72c45b`:
[gcode.c](https://github.com/gnea/grbl/blob/40eb439bf2afc4c6f3003836c396e183ba72c45b/grbl/gcode.c).
It accepts G54–G59, G49, G92.1 and G91.1. G91.1 is an accepted no-op because
incremental IJK is the only supported arc-centre mode. G92.1 is emitted on a
separate block from G49 to avoid combining axis-command groups. These source
checks establish command intent, not execution evidence for a target machine.

## Remaining acceptance

- Record the exact tested controller build and representative stock/tools/origin/
  operation fixtures. GRBL 1.1 software targeting is confirmed; physical-machine
  setup remains separate and unspecified.
- Pin and run an independent controller parser/simulator on representative actual
  exports, including arcs/helices, inch/mm, manual tools, face flips and rejection
  cases. Preserve source identity and evidence; do not treat TerraTec's own path
  reader or startup-state regression as independent consumer acceptance.
- Reconcile controller diagnostics with machine/setup limits and document losses.
- Keep physical clearance, fixture/holder motion, manual zeroing and R15 dry-run
  acceptance separate from software parsing.

Finish checklist remains **4/18 accepted; 14 remain**. Historical scores stay frozen.

## Local validation of this increment

All 882 Node tests, the production build and unchanged bundle budgets pass.
The focused regression covers both export entry points and four units/line-number
combinations. Independent controller consumption is still outstanding.

## Independent consumer gate added

`tools/prepare_grbl.py` downloads exact commit archives for GRBL 1.1h and its
upstream host simulator, verifies their SHA-256 and sizes before extraction,
and builds `gvalidate.exe`. The firmware parser/protocol/motion implementation
is unchanged. Only the simulator's host validator is adapted to initialize
EEPROM/default settings/parser/planner and report parser positions after
successful blocks. `-fcommon` accommodates the older host AVR stub globals on
modern GCC. Both repositories retain their upstream GPL notices; this is a
test-only dependency, not code/binaries included in the TerraTec runtime package.

The fixture is a 100×100×18 mm panel, G54 at its corner/top, 5 mm clearance,
200×200 mm reference travel with 10 mm XY setup offsets. It includes a 10 mm
helical bore and 5 mm peck drilling with a 5 mm tool, a 30×20×6 mm pocket with a
6 mm tool, 6 mm outside profiling with tabs, and a face-B hole mirrored from
v=30 to Y=70 mm. The exact feeds, RPM, depth and fixture limits are retained in
the source fixture and existing tool defaults; they are synthetic acceptance
settings, not recommended real-machine cutting parameters.

Locally, 24 actual exports pass upstream GRBL `$C` check mode: mm/inch,
native/linearized arcs, plain/numbered blocks and A/B/combined programs. Every
planned move endpoint is found in order in the upstream parser's reported
millimetre positions within 0.004 mm; extra setup/retract positions are allowed.
Each case starts with a deliberately altered legal modal/offset state and checks
the first Z clearance independently. The harness requires explicit check-mode
entry, a successful program end and no controller errors. This verifies parser
acceptance and endpoints, not step timing, complete arc sampling or physical motion.

Six controls require upstream rejection: M6 tool changes, G90.1 arc centres,
conflicting units, missing feed, invalid arc radius and protocol line overflow.
Three invalid stock/feed/fixture setups must be blocked before TerraTec export.
Actual unwrapped exports, wrapped check-mode inputs, consumer logs and a report
with fixture/normalized-source/NC/check-input hashes are saved in
`test-results/grbl-controller`. Each run uses a fresh temporary EEPROM directory.

Reproduce (Python 3.11+, C compiler and make; downloads verified upstream sources):

```sh
python tools/prepare_grbl.py /tmp/terratec-grbl
TERRATEC_GRBL_VALIDATOR=/tmp/terratec-grbl/firmware/grbl/sim-reference/gvalidate.exe \
TERRATEC_GRBL_REFERENCE=/tmp/terratec-grbl/verified-consumer.json \
node scripts/check-grbl-controller.mjs
```

CI now runs this same gate and retains its reports with the browser artifacts.
R06 remains in progress until that corrected fixed-source CI run passes.
