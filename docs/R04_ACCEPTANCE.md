# R04 — building and quantity acceptance

Status: **Accepted for the scoped building-planning and software-print model.**
Source: `b1108c04ce1f2a466264a5851a7f7d8d19e48e4e`, `feature/toolset`.
Baseline: [RELEASE_BASELINE.md](RELEASE_BASELINE.md).

## Independent fixture and expectations

The three-room fixture and expected results were hand-specified using Python
standard-library JSON, without a TerraTec quantity calculator or exporter.
The [expected vector](../fixtures/building-acceptance/expected-v1.json) records
all arithmetic, profiles, rates and print assumptions.

| File | SHA-256 |
| --- | --- |
| [source-v1.json](../fixtures/building-acceptance/source-v1.json) | `35787acecf95ce834618c25227bbee253cb1e29d85ea6aeff1d23205c77b81fc` |
| [expected-v1.json](../fixtures/building-acceptance/expected-v1.json) | `7c8d058cb8c7d3f74dd421cc20d712db948dbe3cae123b1490d9f2ceb5563f8d` |

Studio is 6×4×3 m, Kitchen is 4×2×2 m and Store is 2×2×2.5 m. Kitchen shares only
2 m of Studio's wall at the lower 2 m height. Their explicit mirrored door link
represents one physical opening. The Store is separate and rotated 90°. Exposed
windows and different material thicknesses prevent a trivial duplicate-room case.

| Quantity | Independent expected value |
| --- | ---: |
| Combined floor area | 36 m² |
| Combined interior volume | 98 m³ |
| Perimeter sum / shared / unique / exposed boundary | 40 / 2 / 38 / 36 m |
| Room-facing gross / opening / net finish area | 104 / 5.6 / 98.4 m² |
| Shared construction gross area | 4 m² |
| Unique construction gross / void deduction / net | 100 / 3.8 / 96.2 m² |
| Uniform 200 mm nominal volume | 19.24 m³ |
| Mixed Block / Panel net reference area | 76.7 / 19.5 m² |
| Mixed Block / Panel nominal volume | 15.34 / 1.95 m³ |
| Purchase volume after 10% / 20% waste | 16.874 / 2.34 m³ |
| Material costs at EUR 25 / EUR 100 per m³ | 42185 / 23400 cents |
| Total material-only cost | 65585 cents (EUR 655.85) |
| Door records / logical doors; windows | 2 / 1; 2 |
| Drawing opening records / symbols | 4 / 3 |

## Acceptance matrix

| Criterion | Evidence |
| --- | --- |
| Geometry and scope reconciliation | [building-acceptance.test.mjs](../shared/building-acceptance.test.mjs) compares all totals with hand expectations; the browser exports actual building and take-off JSON/CSV. Native per-room area/volume is separately checked as (24,72), (8,16), (4,10). Room-facing finishes are not substituted for unique construction. |
| Materials, waste and prices | Tests compare each material group, purchase volume, integer line cost and total. The browser enters actual per-wall overrides, currency, rates and waste through controls before downloading reports. |
| Missing is not zero | Empty/partial rate lists withhold a total; a zero-valued rate is an explicit priced line. Browser verifies both states before the final two-rate estimate. |
| Blocked/unsupported combinations | Model tests withhold combined quantities/costs for room overlaps, unlinked shared voids and conflicting shared-wall profiles. Browser adds a conflicting shared profile, checks withheld cost, removes it and recovers the original total. Invalid source geometry remains rejected under R03. |
| Active room and order invariance | All three active-room choices and reversed collection order preserve whole-building totals and prices. Planning/report/export operations preserve source project JSON. |
| Scaled sheets | Independent layout requires 5 A4 portrait pages at 1:20, each 210×297 mm, with 10 mm overlap (3.6 m horizontal tile step). Model also checks a single 420×297 mm A3 landscape sheet at 1:100 and rejects untiled non-fitting output. |
| Actual print output | Browser downloads the UI's HTML sheet, checks all five pages at physical print dimensions within one CSS pixel, and creates a PDF using CSS page sizes. It does not merely reconstruct an alternate sheet generator. |
| Persistence | Source project saves and reopens identically through a fresh browser context after packaged-process restart. Planning inputs remain session-local unless exported through the existing source-bound planning/settings workflows; saving a project does not claim to save these inputs. |

## Validation and evidence

- All **876 Node tests** pass locally. Existing independent wall-planning/cost
  compatibility vectors and the broader building/printing suites remain included.
- Initial Foundation run 47545667410 reached the correct estimate but its rapid
  CSV export burst was suppressed by Chromium. No application calculation/export
  error was recorded. The packaged harness now uses the existing source-browser
  pacing policy: fewer than five tracked downloads per 1100 ms before requesting
  the next slot, leaving headroom below the browser's burst threshold.
- Corrected Foundation run 47546290993 passed all 876 Node tests, 8 native
  checks, build budgets, extracted-package recovery, the packaged R04 workflow
  and the full production-browser regression. Container run 47546290984 passed.
- Retained artifact 15943816775 contains `package-browser.json` (`r04Building`),
  `r04-building-reloaded.png` and `r04-building-sheets.pdf`. Independent `pdfinfo`
  inspection confirms 5 pages and an A4 page box of 594.96×841.92 points, within
  one CSS pixel of 210×297 mm. The generated PDF has no JavaScript and is not encrypted.
- R04 is accepted against this matrix. No application calculation/export change
  was required; the download pacing correction is in the test harness.

This scope covers the supported convex-room planning model and software print
geometry, not solid-union material volumes, roof/elevation/structural quantities,
market prices, tax/labour/supplier procurement, physical printer calibration or
an authenticated billing document. Other finish packages retain those boundaries.
