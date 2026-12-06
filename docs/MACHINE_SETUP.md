# Machine limits and fixture planning

Machine limits are optional per-design CAM settings, saved in `cam.machine`.
Enable them under **Machine limits** in the furniture designer. Existing travel,
work offsets, depth, clearance height, feed, spindle and tool-diameter limits
continue to apply. Work XY zero is the panel corner, Z zero is its top surface;
all setup values remain millimetres even when NC output is inches.

## Fixture rectangles

**Add machine fixture** adds a saved keep-out rectangle. Enter its work-relative
X/Y lower corner, X width, Y span and top height above work zero. Up to 32 fixtures
are allowed, with unique IDs, finite coordinates, positive sizes/heights and XY
extents inside machine travel after adding the configured work offset. Negative
work coordinates are permitted when the offset leaves room for them.

The planning check expands each path segment's XY bounding box by cutter radius.
Rapids and cutting moves include their preceding position, including transitions
between tool blocks. Arcs/helices use conservative full-circle bounds. If the box
touches a rectangle and the lowest tip Z on that segment is at/below its top,
`MACHINE_FIXTURE` blocks both individual-panel and combined NC export. Each
fixture is reported once per panel face. A move wholly above the fixture clears
it; missing fixture settings retain previous NC output.

These are conservative planning checks: diagonal boxes and full-circle bounds
can flag paths that would clear in a more exact simulation. Fixtures are treated
as extending downward from their top. Holders, spindle bodies, tool-change/loading
motion and actual controller behavior are outside this model. Fixtures without a face selector retain the legacy behavior and apply to both
faces. Select **Face A** or **Face B** to restrict a rectangle to that face on
every panel. Coordinates are already in the selected face's machining frame;
face-B fixtures are not mirrored a second time. Configure and verify the actual
fixture arrangement for each physical setup. The separate CNC simulation retains
its own fixed machine setup. Passing checks does not certify a machine program.

Clear or remove the rectangle to resolve a setup conflict, or correct the real
fixture/toolpath setup. Disabling machine limits disables these checks. Existing
project save/load preserves fixture settings through design normalization.

## Face selection and preview

Each fixture has a **Panel face** selector: Both faces (default), Face A or Face B.
The optional saved `face` field accepts only `A`/`B`; an absent field means both.
Machine diagnostics carry panel face identity. A fixture conflict blocks its
panel-face export; the opposite clear face can export independently. Combined
NC export remains blocked if any included program has an error.

The lazy **Fixture setup preview** offers a panel-program selector and renders
machine travel, stock, applicable rectangles and XY cutter paths. Work zero is
the panel corner, X points right and Y up. Red fixtures have reported conflicts
for that exact panel face; amber fixtures have no reported conflict. The label
list includes fixture IDs and top heights. Path display stops at 2000 segments
with an explicit notice; full-program export validation is unaffected. Arc
outlines represent the conservative full circle. The overlay is a read-only
planning view and does not change the separate CNC machine simulator.

## Read-only setup reports

**Check machine setup** in the designer produces a deterministic report for the
current normalized design. **Export machine setup report** saves JSON with its
SHA-256 source identity, machine/fixture settings, panel-face program summaries
and CAM diagnostics. Editing the design clears the report; stale async work is
not displayed. Checking or downloading never applies inputs or changes history.

For a standalone design JSON file, run:

```
npm run check:machine-setup -- design.json [--require-clear]
```

This accepts a design object, not a whole project or raw G-code. Input must be a
regular file up to 1 MiB. The plain command returns exit 0 for a valid report,
including blocked setups. `--require-clear` returns 0 only for a nonempty CAM plan
with machine checks enabled and no CAM errors. `blocked`, `not-enforced` and
`no-programs` return exit 1 in strict mode. Invalid input also returns 1; bad
arguments return 2. Reports use stdout; errors use JSON stderr with the report
included for strict-clearance failure. Call `node scripts/check-machine-setup.mjs`
directly for stdout without npm banners.

Source hashes identify the normalized design, not raw file bytes, price
claims, authorship or hardware approval. A clear report is a planning check;
existing NC export gates still recompute validation. Other CAM errors also
block a clear report, even when no machine-limit errors are present.

Independent compatibility vectors under `fixtures/machine-setup/` pin rapid
crossings, vertical clearance, radius contact/clearance, A/B selection, legacy
both-face behavior, arc interior bounds, stock size and work-offset envelopes.
Tests pin fixture bytes and expected diagnostics separately from the CAM
exporter. The hand-specified design fixture adds per-face report and CLI checks.

## Per-panel assignments and printable sheets

The fixture's **Panel** selector defaults to **All panels**. Choosing a panel
saves its stable `partId`; face filtering still applies within that panel.
Validation rejects assignments to missing or non-panel parts. Removing a panel
also removes its specifically assigned fixtures and preserves shared fixtures.
Duplicating a panel keeps existing assignments on the original; set up the copy
explicitly. Preview filtering, CAM checks and report counts share the same scope
rule. Unassigned fixtures retain their existing all-panel behavior.

After **Check machine setup**, **Export printable machine setup sheets** downloads
a standalone A4 HTML document with a separate section per panel-face program.
It contains the source hash, overall report status, per-face errors, stock size,
machine limits, applicable fixture coordinates/heights and a fitted plan diagram.
The diagram is explicitly not to physical scale. Table headers repeat if long
fixture lists span pages; the section count is not a guaranteed printed page
count. Blocked and disabled setups are clearly labelled, and empty designs
produce an explicit no-program notice. HTML escapes user text and requires no
external assets. Open the downloaded HTML and print it; it does not certify
machine/controller suitability. Source edits invalidate the report and prevent
stale asynchronous sheet exports.

## GRBL startup work frame

GRBL NC export explicitly selects G54 before the first Z clearance move. It stops
spindle/coolant (`M5 M9`), selects output units, absolute XYZ, XY plane,
units-per-minute feed and incremental arc centres, cancels cutter compensation,
tool-length compensation and canned motion, and clears the temporary G92 offset
with `G92.1`. This prevents a previously selected G55–G59 frame, temporary offset
or dynamic tool-length offset from silently changing the exported coordinates.
It does not write stored G54 offsets, home the machine or establish physical zero.

Set and independently verify the actual G54 panel-corner/top-surface zero before
running. A zero established only through G92 is deliberately cleared at program
startup. The manual-tool-change pause still requires fitting the named tool and
setting/verifying Z zero for that tool before resuming; startup cancellation is
not repeated after each pause. Any zeroing commands issued during a pause are
outside the emitted file and must be checked on the actual controller.

GRBL 1.1 is the user-confirmed software target. This change hardens its existing
post; it does not establish physical-machine or controller-parser acceptance. R06 remains
open pending the named target and independent receiving-controller checks, and
R15 still requires the separate qualified-operator dry run.
