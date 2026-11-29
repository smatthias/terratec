# Uniform wall material take-off v1

In **Floor plan → Whole-building quantities**, open **Wall material take-off**.
Enter a planning material label and a thickness from 1 to 2000 mm. The inputs apply
uniformly to every wall and remain local to the panel; they are not persisted wall
assignments. JSON/CSV exports preserve the profile, units, shared-span details,
unresolved opening records and counting assumptions. Opening the panel and
exporting do not edit projects or history.

## Counting

Existing building quantities retain their room-facing finish areas: both sides
of a shared wall count as finish faces. This separate report counts construction
reference area once where interior boundary lines coincide under existing
adjacency tolerance. Common height is the lower room height; upper portions of a
taller room remain in its own construction area. All rooms share floor elevation
zero in this model.

- Unique gross reference area = summed room-facing gross area − shared span area.
- Unique opening deduction = summed opening face area − linked shared void area.
- Unique net reference area = unique gross reference area − unique opening deduction.
- Nominal material volume = unique net reference area × supplied thickness.

Only explicit validated opening links reconcile a shared void. Any unlinked
opening intersecting a shared span below its common height withholds net area
and volume, even if another opening happens to coincide on the other side.
An opening entirely above the lower room is an exposed void, not a shared
conflict. Overlapping rooms withhold unique gross/net quantities and volume.
Room-facing gross sums remain visible; they are not a physical wall union.

For two adjacent 6 × 4 × 2.8 m rooms: summed wall faces are 112 m², common span
area is 11.2 m² and unique gross reference area is 100.8 m². An explicitly linked
0.9 × 2.1 m door deducts 1.89 m² once, giving 98.91 m² net and a nominal 9.891 m³
at 100 mm thickness. Finish quantities still retain both room-facing surfaces.

## Scope

The report uses a uniform user-supplied planning material/thickness, not inferred
construction materials or persisted assemblies. Nominal volume is an area
extrusion, not a merged solid: junction/corner corrections, layered walls,
elevations, waste, densities, cost and structural suitability are excluded.
Coincident interior outlines are a planning assumption rather than proof that
rooms share a physical wall of compatible material. No manufacturing order or
purchasing bill is created. Per-wall profiles and material reconciliation are
future work.

Shared spans retain both source room/wall IDs for inspection. JSON format is
`terratec-wall-material-takeoff`, version 1. CSV quotes fields and protects
spreadsheet-like text. The report is read-only and introduces no project schema
change. The panel loads on demand; closing it discards its planning inputs.
