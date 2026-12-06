# R14 runtime and operational limits

Run `node scripts/check-runtime-limits.mjs` after building the native core.
The drill starts loopback servers with disposable storage and reports
observations as JSON. It leaves the existing project and scheduler limits in place.
Foundation CI runs the same drill on Ubuntu 22.04 and Node 22, and includes
`runtime-limits.json` in the workspace evidence. The report identifies the CI
commit and flags HTTP, timeout and storage behavior separately from timings.

| Case | Local result |
| --- | --- |
| 32-wall native geometry | 20 requests, median 5.3 ms, p95 8.4 ms |
| Workshop planning preview | 31 dates, 128 requests, 124 scheduled and 4 unschedulable, 14.3 ms |
| Project request envelope | Exactly 64 KiB accepted, 64 KiB plus one byte rejected with 413 |
| Rejected project writes | Malformed JSON and 33 walls rejected with 400. Saved bytes survived all rejected writes. |
| Native timeout | A deliberately stalled core returned 503 after about 5.0 s. The health endpoint still answered. |
| Storage path failure | A file in place of the data directory returned 503 and remained intact. Correcting the path restored save and restart persistence. |

This run used Debian 13 x64 with Node 24.22.3. Peak RSS for the combined
Node drill and loopback server was about 74 MiB. The observations come from a
single local run and exclude native-child and browser memory. Deployment
latency and memory budgets still need measurements on the Ubuntu/Node 22
baseline at a fixed source revision.
