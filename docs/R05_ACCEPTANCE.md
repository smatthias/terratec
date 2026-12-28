# R05 — building DXF acceptance

Status: **Accepted for the scoped planar reference exchange.**
Tested source: `1faf0926895534122b13d5ffd625657e2a9c57c0`, `feature/toolset`.
The engineering target is R2000/AC1015 DXF in millimetres, north-up,
LibreCAD 2.2.1.5 Linux x86_64. The user confirmed this R01 product target on 22 December 2026.

## Evidence

Foundation run [47552128600](https://github.com/smatthias/terratec/actions/runs/47552128600)
and Container run [47552128661](https://github.com/smatthias/terratec/actions/runs/47552128661)
passed. Foundation includes 881 Node tests, native checks, build budgets,
package recovery, the packaged UI workflow and full production-browser regression.
Artifact `workspace-screenshots` ID **15947025050** retains the actual UI DXF,
consumer report, original/roundtrip PDFs and browser evidence.

| Acceptance criterion | Result |
| --- | --- |
| Actual UI export | Three-room fixture exported through the packaged browser; 22 entities, 3 rooms, millimetres, AC1015. |
| Independent read/write | ezdxf 1.4.5 audited with zero errors and zero fixes, then resaved. Both files pass source-bound read-only verification. |
| Units and geometry | Independent wall bounds [-7000,-2000,7000,2000] mm; 17 LINE, 1 ARC, 4 TEXT entities with retained source metadata. |
| Actual receiving application | Pinned LibreCAD 2.2.1.5 opened both UI export and independently resaved DXF and produced A3 PDFs at 1:100. |
| Rendered content | Both PDFs: 31560 bytes, 623 dark raster pixels, bounding box [165,145,346,215] at 512-pixel raster scale; nonblank content and expected scale bounds passed. |
| Rejection and recovery | Changed geometry, unitless file and removed identity metadata rejected. Browser also checks unit mismatch, cleared stale reports, retry and unchanged project JSON. |
| Runtime and delivery | Dedicated lazy DXF budget passes; Python, ezdxf and LibreCAD remain test dependencies. |

The official AppImage was verified before execution against SHA-256
`0889296c62cd852df5ae6f559b840ec94a10b4e8514f0cbb04115e19fe74561f`
and exact size 41607480 bytes. CI uses Xvfb because its bundled Qt provides XCB.
The earlier Ubuntu LibreCAD 2.1.3 attempt lacked the required console conversion;
that failed attempt is not acceptance evidence.

## Boundaries

This adapter exports planar room wall references, opening symbols, ASCII room
labels and source IDs. Verification compares supported drawing data without
importing or mutating the model. Heights, materials, furniture, arbitrary CAD
entities, BIM reconstruction, styling/visibility fidelity, CNC suitability and
authenticity are outside this acceptance. LibreCAD proves read/render compatibility;
the independent write/roundtrip is performed by ezdxf, not a claimed LibreCAD save.
See [BUILDING_DXF.md](BUILDING_DXF.md) for reproduction and losses.

Finish checklist: **4/18 accepted; 14 remain**. Historical milestone estimates
remain frozen. Next is R06 controller/machine scope and output validation.
