# R06 — controller output validation

Status: **In progress; not accepted.** Working software baseline: the existing
GRBL 1.1 post. No physical machine or controller build has been user-confirmed.
This baseline does not close R01 target selection.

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

- Confirm controller build/machine, stock, tools, origin and supported operations.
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
