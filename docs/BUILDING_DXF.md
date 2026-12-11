# Building DXF exchange — R05 working target

Engineering-selected working target: **DXF R2000 (AC1015), LibreCAD 2.2.1.5 AppImage on Ubuntu
22.04**. This follows the instruction to proceed with R05; it is not recorded as
a user-confirmed CAD preference. R01 remains open for product target choices.

## Supported direction and geometry

Open Floor plan → Building DXF exchange → Export building DXF. This is separate
from the existing furniture panel/CAM DXF exporter. The new adapter exports a
full-scale 2D building reference drawing: one DXF unit is one millimetre, using
`$INSUNITS=4`; CAD X is TerraTec world X and CAD Y is negative TerraTec world Z
(north up). Z is zero. It has no Python or CAD dependency at application runtime.

The fixed layers are TT_WALLS, TT_OPENINGS, TT_LABELS and TT_NOTES. Each room's
outline is retained independently, including coincident shared edges. Window
markers and door leaf/quarter-circle symbols are illustrative; explicit paired
openings are drawn once. Outlines are not cut into CNC toolpaths. Furniture,
heights, elevations, wall assemblies, quantities and physical materials are not
exported. This is not a BIM, manufacturing or general parametric CAD import.

Room and wall/opening identifiers are retained as TERRATEC XDATA on each entity.
Room labels are transliterated to ASCII; non-Latin characters and DXF formatting
characters may be replaced. Labels do not serve as identifiers. The R2000
container template was generated with ezdxf 1.4.5, with fixed dates/GUIDs and four
layers plus the registered TERRATEC application. Application export is deterministic
for identical input; no external library runs in the deployed application.

## Read-only comparison and losses

Verify building DXF checks a bounded (4 MiB / 20000 entities) drawing against the
current supported 2D plan. It accepts LINE, ARC and TEXT records in millimetres
with their required source identifiers. It checks positions, arcs and label data
within 0.00001 mm numeric tolerance, not project height/material/furniture state,
CAD styling/visibility or authorship. Handles, file ordering and unrelated DXF
metadata are not a project identity or signature. Only this adapter's scoped
entities are accepted; BLOCK/SPLINE/other geometry is not silently converted.

Changing geometry or units, losing IDs, or omitting/duplicating expected entities
rejects the comparison. A rejected file clears the previous result. Loading a
file never creates rooms or changes the project. CAD software that drops XDATA,
converts primitives or changes the coordinate system may produce a usable
external drawing that this strict comparison intentionally rejects.

The independent round-trip is **DXF → ezdxf → resaved DXF → TerraTec comparison**.
The actual application path is **browser DXF download → LibreCAD → PDF**. This
scope does not claim that a LibreCAD GUI-edit/save cycle preserves every ID or
that arbitrary CAD geometry can reconstruct a TerraTec project.

## Compatibility evidence and reproduction

- `node --test shared/building-dxf.test.mjs` verifies deterministic export,
  explicit units/north-up orientation, an independently resaved frozen fixture,
  rejection guards, label losses and intentional height omission.
- `node scripts/check-building-dxf.mjs --skip-consumer` runs the independent
  ezdxf 1.4.5 audit/read/write checks and negative vectors locally. Its report
  explicitly says the LibreCAD consumer was not run; this cannot accept R05.
- Full acceptance command:
  `xvfb-run -a node scripts/check-building-dxf.mjs --input test-results/r05-ui-building.dxf --python python`
  requires ezdxf 1.4.5, LibreCAD and Poppler tools. CI extracts a checksum-pinned
  official LibreCAD AppImage without FUSE and installs these test-only
  dependencies and uses the actual browser-downloaded drawing as its input.
- The independent checker pins the three-room fixture's 12 room boundaries,
  17 lines / 1 arc / 4 text entities, source IDs, 6000 mm Studio north wall and
  [-7000,-2000,7000,2000] mm wall bounds. Audits must have zero errors and fixes.
- The actual pinned AppImage provides the XCB platform plugin; CI runs it on
  a private Xvfb display, exports original and independently
  resaved files at 1:100 to A3 PDF, and checks for nonblank, appropriately scaled
  geometry in rendered PDF rasters. Exact consumer version and output metrics
  are recorded. No interactive GUI or real printer calibration is claimed.
- Reports/DXF/PDFs are stored in `test-results/building-dxf-compat/`; browser
  evidence includes `r05-ui-building.dxf`, `r05-building-dxf.png` and the
  `r05Dxf` section of `package-browser.json`.

Independent fixture: [independent-roundtrip-v1.dxf](../fixtures/building-dxf/independent-roundtrip-v1.dxf)
was read/audited/resaved by ezdxf 1.4.5 from the exported
[three-room source](../fixtures/building-acceptance/source-v1.json), not rewritten
by the TerraTec verifier. Compatibility passed the actual CI consumer and full regression at `1faf092`.
R05 is accepted for the scoped working target; see [R05_ACCEPTANCE.md](R05_ACCEPTANCE.md).
R01 product confirmation remains open.

## Primary format/consumer references

- [Autodesk DXF header variables and INSUNITS](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm)
- [Autodesk LINE group codes](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-DXF/files/GUID-FCEF5726-53AE-4C43-B4EA-C84EB8686A66.htm)
- [LibreCAD console/DXF2PDF tool](https://docs.librecad.org/en/2.2.0_a/guides/console-tool.html)
- [ezdxf 1.4.5 document management](https://ezdxf.readthedocs.io/en/stable/drawing/management.html)
