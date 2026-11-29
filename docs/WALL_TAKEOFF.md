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

## Waste allowances and material-only cost estimates

Open **Waste and material cost** to enter a rate per m³ and waste percentage for
each material/thickness group. No rate is prefilled or inferred. All groups need
explicit rates for a complete total; a blank rate is missing, while an entered
zero is a legitimate zero-cost assumption. Waste defaults to 0% and accepts
0–100% with at most two decimal places. Rates accept two decimal places.

Supported two-decimal currencies are EUR, USD, GBP, AUD and KES. Changing currency
relabels entered rates and never performs exchange conversion. Rates and waste
remain session-local; they are not included in the existing wall planning files.
Dedicated JSON/CSV cost exports preserve the rate, allowance, quantity, currency,
line status, rounding scope and complete-total availability.

The estimator recomputes validated per-profile take-offs. Overlapping rooms,
shared-profile mismatches and unresolved shared openings keep procurement and
cost totals withheld, regardless of rates. Material grouping still includes both
material and thickness, and matching shared construction/linked voids count once.
Missing rates withhold the total instead of manufacturing a partial sum as a
complete budget; priced lines can still be inspected individually.

For each priced group, nominal volume rounds to the nearest 0.000001 m³, waste
increases that rounded quantity, and purchase volume rounds upward to that same
increment. Integer/BigInt arithmetic then rounds the line cost half-up to integer
minor units. The total sums those already rounded line amounts. For example,
11.25 m³ with 10% waste becomes 12.375 m³; a rate of 1.00 currency units/m³
produces 12.38 after line rounding.

The API `wallMaterialCostEstimate(project, defaultProfile, assignments, pricing)`
accepts `{currency, rates}`; each unique rate is
`{material, thicknessM, wasteBps, unitRateCentsPerM3}`. Labels must match an existing
group exactly. Waste uses integer basis points 0–10000; rates use integer minor
units 0–100000000 per m³. Duplicate/stale/invalid rows and unsafe amounts reject
the estimate. JSON/CSV helpers use the same computation; neither changes source
projects, quantities or pricing inputs.

This is a user-input material planning estimate, not a market quotation, invoice
or purchase order. Tax, delivery, labour, pallet/stock-unit rounding and currency
conversion are excluded. Volume retains all wall-take-off physical assumptions;
adding a waste allowance does not resolve uncertain geometry or materials.

## Source-bound cost settings files

**Export wall cost settings** stores currency, explicit rates and waste in a
separate `terratec-wall-cost-settings` v1 file. It embeds a validated planning-file
snapshot and protects the payload with `settingsSha256`. `estimateSha256` binds
the recomputed structured line amounts/status, not explanatory scope text. Files
are limited to 512 KiB; existing plan/rate/profile bounds remain enforced. No
project backup, invoice or purchasing order is included.

**Import wall cost settings** requires both the same normalized project and the
same default/override planning profiles. If profiles differ, reload the matching
wall planning file first; cost reload does not silently replace those profiles.
Active-room selection and room ordering remain source-compatible. Currency,
rates and waste replace current cost inputs only after all integrity, profile,
rate and recomputed-estimate checks pass. Failure preserves existing values.
Source/profile/input changes during asynchronous operations reject stale work.
Project data and history remain untouched.

Partial rates, explicit zero prices and conflicted planning states can be saved.
Reload retains their missing-rate or withheld-quantity state; it does not invent
rates or turn a blocked estimate into an available one. New session settings
replace the complete rate map, so rates absent from an archived file remain
missing instead of inheriting current values. Prices are user claims; hashes do
not authenticate rates or perform exchange conversion.

APIs: `exportWallCostSettings(project, defaultProfile, assignments, pricing)` and
`verifyWallCostSettings(project, defaultProfile, assignments, text)`. Settings
normalize rate/assignment ordering for deterministic output. Verification returns
normalized pricing, a recomputed estimate and source/planning/settings hashes.
The existing wall planning v1 and cost-report v1 formats are unchanged. Export
before closing the cost panel to retain settings across sessions.

## Read-only archived cost verification

The cost panel's **Verify archived cost settings** reads a settings file against
its current source project using the archive's embedded planning profiles. It
reports currency, rate count, missing-rate count, estimate/quantity status, exact
minor-unit total and source/planning/settings hashes. Verification does not apply
archived profiles, rates or waste to the panel, project or history. Current panel
profiles may differ; the existing import action still requires matching profiles.
Source changes clear the report and stale async results are discarded. A failed
check clears the previous report rather than leaving a stale success visible.

`npm run check:wall-cost -- project.json cost-settings.json [--require-available]`
performs the same read-only check with bounded regular-file input (512 KiB for
settings; the existing project limit applies). Exit 0 means consistent, including
valid missing-rate or blocked estimates; `--require-available` instead requires
an available estimate (explicit zero prices qualify). Exit 1 is verification or
availability failure; exit 2 is invalid usage. Reports are JSON; failure diagnostics
are JSON on stderr. Neither mode authenticates prices or creates a quotation.

`fixtures/wall-cost/` contains independently hand-specified priced, missing-rate,
zero-price and conflicting-profile archives, plus checksum and rehashed-estimate
failures. Python standard-library JSON/SHA-256 generated their hashes without
calling TerraTec's exporter. Tests pin the manifest/bytes, exact reports, CLI
availability semantics and unchanged inputs.
