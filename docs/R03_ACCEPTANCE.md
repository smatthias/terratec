# R03 — solver and geometry boundary acceptance

Status: **Accepted for the scoped bounded convex-room model.**
Source: `0d85a806734b5a14b2f60823b2d242927f992f2f`, `feature/toolset`.
Baseline: [RELEASE_BASELINE.md](RELEASE_BASELINE.md).

## Defects corrected

The former local-turn test accepted a self-intersecting five-point star and a
square traversed twice. Both JavaScript and native validation now require every
non-endpoint vertex to lie strictly on the interior side of every directed edge.
This enforces the intended convex, single-ring model rather than merely matching
turn directions. The operation remains bounded by 32×32 vertex/edge comparisons.

Translated minimum-span rooms could also fail because subtracting decimal
coordinates produces slightly less than 0.1 m. Both polygon validators now use
a 1e-9 m margin on the 0.1–1000 m span checks, matching the existing wall-length
roundoff policy. Finite coordinate bounds remain ±1000 m; direct dimension-input
validation is unchanged. Convexity cross products retain the existing 1e-8 m²
threshold and constraint residual tolerance remains 1e-6.

Previously stored multiply wound/self-intersecting rings now fail validation;
the application does not silently repair or rewrite them.

## Acceptance matrix

| Criterion | Reproducible evidence |
| --- | --- |
| Native/JavaScript agreement on boundary vectors | [vectors-v1.json](../fixtures/geometry-boundaries/vectors-v1.json) freezes triangle, translated minimum span, maximum span, star, double-wound square, too-small/large spans, coordinate overflow, reversed winding and collinearity cases. Both implementations accept/reject each vector consistently; accepted native areas/volumes match expected values. |
| Supported 3–32-wall rings | [geometry-boundaries.test.mjs](../shared/geometry-boundaries.test.mjs) exercises every count at radius/offset pairs (1,0), (10,300), (100,-400): 90 deterministic cases. Area, volume and perimeter are checked against regular-polygon analytic formulas. |
| Solvable constraints and retained locks | Each matrix case locks its first point, applies a small length edit, checks unchanged locked coordinates, satisfied residuals and full project validity without mutating its source. |
| Constraint count boundary | A 32-wall ring with 32 point locks and 32 lengths validates at 64 constraints. Adding a 65th constraint is rejected without modifying input. |
| Bounded infeasibility | Locked-point length conflict yields bounded diagnostics; an impossible 32-wall length system exits at exactly 256 iterations with unsatisfied residuals and unchanged input. Wall-lock editing is rejected. |
| Geometry and topology rejection | Wall counts 0,1,2,33; non-finite/out-of-range coordinates; repeated/collapsed geometry; removal below three walls and splitting beyond 32 walls are rejected without committing a room. |
| Repair provenance and atomicity | Existing endpoint, wall-move, wall-replacement, wall-split and wall-removal repair suites remain in the full Node regression; they check stale/altered previews, explicit rule relaxation, opening preservation and undoable commits. No new repair implementation is claimed. |
| Packaged UI and receiving native process | [geometry-boundaries-browser.mjs](../scripts/geometry-boundaries-browser.mjs) imports [maximum-room-v1.json](../fixtures/geometry-boundaries/maximum-room-v1.json), calculates analytic 32-wall metrics, rejects the star import while preserving the full current project, saves, restarts the packaged process and recalculates after fresh-context reload. |

## Validation and scope

- All **871 Node tests** pass locally, including the new six-test acceptance suite.
- Local native binary compiled statically with C++17 and warnings enabled; the
  fixture/native matrix runs the actual executable. Local CMake is unavailable;
  CMake/CTest verification is delegated to the Foundation workflow.
- Production build and existing bundle budgets pass; budgets were not increased.
- Extracted-package process/replacement-installation/offline-backup recovery passes.
- Foundation run 47544060932 passed native CMake/CTest (8 checks), all 871 Node
  tests, build budgets, extracted-package recovery, the packaged R03 UI/native
  workflow and the full production-browser regression.
- Container run 47544061052 passed. Packaged evidence is retained in
  `test-results/package-browser.json` under `r03Geometry`, with
  `test-results/r03-geometry-reloaded.png`.
- R03 is accepted against this matrix. Full product release acceptance remains R18.

This is bounded acceptance of the supported convex-room model, not an exhaustive
proof for every real-valued polygon, an unbounded solver, arbitrary non-convex
rooms, BIM geometry or a runtime performance certification. R14 remains separate.
