# R11 closed-floor water-storage acceptance

The source-checkout CLI accepts a verified TerraTec model export and a clean
checkout of the [pinned R10 receiver](R10_VALIDATION.md). Check the supported
scenario and receiver before running:

```sh
node scripts/run-terraflux-surface-water.mjs --capabilities
node scripts/run-terraflux-surface-water.mjs model.json /path/to/terraflux-physics
```

The bridge reads the floor coordinates from the model export, converts TerraTec
X and negative Z to the grid east and north axes, and runs the native kernel
in a temporary workspace. The output names the source project, model and room
by hash or ID, records the grid, forcing and receiver commit, and includes a
result checksum. The checksum covers the UTF-8 compact JSON of the returned
object before `resultSha256` is appended.

The reference fixture produced a 6 × 4 grid at east −3 m and north −2 m, 24
depths of 0.002 m and a final volume of 0.048 m³. Two runs against the same
export produced byte-identical JSON. A modified export, a valid 7 m floor and
an incompatible receiver commit were each rejected.

The first bridge runs from the source checkout with Git and a C++17 compiler.
The existing browser model viewer has its own workflow. The recovery drill can be run with the pinned receiver checkout:

```sh
node scripts/check-terraflux-surface-water-recovery.mjs /path/to/terraflux-physics
```

The drill builds and runs the real kernel, uses disposable processes to
simulate compiler failure, native exit after partial output, invalid output,
native timeout, and cancellation during compilation or native execution, then
rebuilds and reruns the real kernel. The failed and cancelled attempts emit no
result, the temporary workspace is removed, and the final run matches the
original result byte-for-byte. The exported model remains unchanged.

## Fixed-source evidence

On 7 December 2026, the closed-floor probe, both upstream native checks, all
22 TerraTec handoff and receiver tests, and the CLI recovery drill passed
from a clean TerraTec checkout at
`ec038a38d1b1f1765b6cb969e97e8b16ec7c74d7` with TerraFlux Physics
`8fbe639f9530842dd9e76b59a58780200542c123`. The real run and post-failure
replay yielded result checksum
`244a1df8ff8df0955c6702ac927ead909e90de5ce4b832d30fec48fd5accecb6`.
The test left the source checkout, export and receiver files unchanged.

R11 is accepted at `ec038a3` for the source-checkout CLI and the R10 closed
6 × 4 m floor fixture. R17 reruns the scoped checks on the integrated release
source.
