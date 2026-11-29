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

## Per-wall planning profiles (report v2)

Expand **Per-wall planning profiles**, select a room/wall, enter the override
material and thickness, and choose **Set wall planning profile**. Other walls
continue using the default profile. Remove an override to return that wall to
the default. These are still session-local planning inputs: closing the panel
discards them, and no project/history/schema is changed.

Both sides of a shared span must have exactly matching trimmed material labels
and identical numeric thickness. Labels are case-sensitive identifiers, not a
material catalogue or a test of physical equivalence. Conflicts list both room/
wall IDs and effective profiles. Any conflict withholds all grouped construction
areas and all net/volume totals until reconciled. Independent geometric unique
gross area remains available. Existing overlap and unresolved-opening checks
still block the relevant quantities; matching materials cannot bypass them.

With matching profiles, common construction area and linked voids are attributed
once to the stable first room/wall side. Exposed areas and upper portions retain
their own wall profile. Material groups use both material and thickness; one label
at two thicknesses forms two groups. JSON v2 includes the default profile, explicit
scoped overrides, wall ledger, grouped quantities and conflicts. CSV includes
groups, conflicts, wall records, unresolved openings and assumptions. Removing
all overrides restores the existing uniform v1 report, preserving that contract.

The API `wallProfileTakeoff(project, defaultProfile, assignments)` accepts at most
512 unique `{roomId, wallId, material, thicknessM}` assignments. Missing/retired
room/wall IDs, duplicates and invalid profiles reject the report rather than
silently discarding assignments. JSON/CSV helpers use the same validation. This
increment does not persist assignments, resolve layer assemblies, infer equivalent
materials, split a wall into different construction profiles or change the nominal
volume assumptions above.

The floor-plan overview now renders in a fixed overlay above floating desktop
panels, keeping its Back to room control and take-off inputs reachable. This
corrects a browser-tested interception by the Surfaces window; the regression
uses normal clicks rather than forced interactions.

## Source-bound planning files

**Export wall planning file** saves the default profile and complete override set
as `terratec-wall-profile-plan`, version 1. It includes a normalized source-project
SHA-256 and whole-payload checksum, but no project snapshot or quantity cache.
Files are limited to 256 KiB and retain the 512-assignment/profile validation rules.
Conflicted or unresolved plans can be saved; reloading does not make their
quantities available or bypass reconciliation.

**Import wall planning file** verifies strict fields/version, checksum, source and
all settings before replacing panel values. Failure leaves current inputs intact.
Project/history/schema data are never imported or changed. Export a planning file
before closing/reloading the panel if the settings need to be retained. These
files are separate from project save/recovery and do not auto-save to the service.

Source matching includes normalized project content, including geometry,
placements, names, furniture and other rooms. Merely selecting another active
room or reordering room entries does not invalidate a plan; the active-room alias
is omitted and room entries sort by stable ID for hashing. Changed project data
requires a new plan. Stale or duplicate wall assignments are rejected, not silently
rebound. Project/input changes during asynchronous operations discard stale work.

The API is `exportWallProfilePlan(project, defaultProfile, assignments)` and
`verifyWallProfilePlan(project, text)`. Export normalizes profiles and sorts scoped
assignments. Canonical SHA-256 uses recursively sorted object keys, preserved
array order and UTF-8 JSON without whitespace. `planSha256` excludes only itself.
Hashes establish consistency, not authenticated authorship or material suitability.
The existing take-off v1/v2 report formats remain distinct from planning files.

## Read-only archived verification and CLI

**Verify an archived planning file** checks a file against the current project
without loading its profiles. The report includes source/plan hashes, override
count, quantity status and conflict/opening counts. A valid plan can still have
withheld quantities. Failed verification clears previous evidence; source changes
and stale asynchronous work invalidate results. Panel inputs, project and history
remain unchanged. This is separate from **Import wall planning file**, which
replaces panel settings only after validation.

```sh
npm run check:wall-plan -- project.json planning.json
npm run check:wall-plan -- project.json planning.json --require-available
```

The source-checkout CLI emits a JSON consistency report and exits 0 for valid
plans, including valid conflicted plans. `--require-available` instead exits 1
when quantities are withheld, returning the consistency report inside its JSON
error. Invalid files/source data also exit 1; invalid arguments exit 2. Direct
`node scripts/check-wall-plan.mjs` avoids npm banners for machine-readable stdout.
Reads are bounded regular files: project 64 KiB, planning file 256 KiB. The CLI
never writes inputs or application storage, loads profiles, or contacts a service.

`checkWallProfilePlan(project, text)` exposes the same read-only report API.
[Independent frozen fixtures](../fixtures/wall-planning/README.md) pin valid and
invalid v1 files, byte hashes and exact reports. Hash consistency does not prove
authorship, suitability of material choices or historical execution.
