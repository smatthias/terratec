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
