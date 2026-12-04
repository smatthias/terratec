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
motion and actual controller behavior are outside this model. The same setup
is checked against all generated panel faces; configure and verify the actual
fixture arrangement for each physical setup. The separate CNC simulation retains
its own fixed machine setup. Passing checks does not certify a machine program.

Clear or remove the rectangle to resolve a setup conflict, or correct the real
fixture/toolpath setup. Disabling machine limits disables these checks. Existing
project save/load preserves fixture settings through design normalization.
