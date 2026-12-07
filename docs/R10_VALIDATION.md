# R10 receiving physics candidate

The proposed first receiver is the native `advance_surface_water` kernel from
[TerraFlux Physics commit 8fbe639](https://github.com/smatthias/terraflux-physics/commit/8fbe639f9530842dd9e76b59a58780200542c123).
It advances water depth on a closed, four-neighbor grid with no georeference.

| Contract field | Proposed first scope |
| --- | --- |
| Source geometry | One flat, axis-aligned rectangular floor, 6 × 4 m in the reference fixture. The bridge must reject openings, furniture, additional rooms, and unsupported placement. |
| Frame and grid | TerraTec X maps to grid east and negative Z to north. Y is elevation. The grid uses 1 m cells, row-major from the southwest, with a closed perimeter. |
| Material and bodies | Impermeable reference floor and perimeter. The kernel takes elevation, active mask, initial water depth, and rain depth arrays. No furniture, rigid bodies, friction, infiltration, or structural loading is included. |
| Forcing | One 10 s step at routing speed 0.1 m/s, initially dry, with 0.002 m rain depth per active cell. These are fixture values. |
| Results | Per-cell depth in metres and initial, added, final, and residual water volume in cubic metres. The bridge must also retain source and receiver identity. |
| Capability negotiation | The bridge must identify the pinned receiver and scenario before running, and reject unsupported geometry or physics options. |

The expected outcome is 24 cells at 0.002 m depth, with 0.048 m³ added and
0.048 m³ retained, to within the fixture tolerance of 1e-12 m³. The direct
native probe checks this result and rejects rainfall on an impermeable masked
cell. The upstream surface-water and basin tests also passed when built from
the pinned source.

The TerraTec project fixture exported as one flat 6 × 4 m floor without
openings or furniture. The native probe was supplied the equivalent numerical
grid directly. The [R11 bridge validation](R11_VALIDATION.md) records the source-bound run from the exported geometry. This candidate covers the reference
water-storage exercise. An indoor flood prediction or building assessment
would require separate evidence.

## Reproduce the native probe

From the TerraTec checkout, point `receiver` to a checkout of the pinned
TerraFlux Physics commit.

```sh
g++ -std=c++17 -O2 -I"$receiver/include" \
  fixtures/terraflux-surface-water/kernel-check.cpp \
  "$receiver/src/weather/surface_water.cpp" \
  "$receiver/src/weather/surface_outlets.cpp" -o /tmp/terratec-surface-water-check
/tmp/terratec-surface-water-check
```
