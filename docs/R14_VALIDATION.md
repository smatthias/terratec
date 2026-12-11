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
single local run and exclude native-child and browser memory.

## Ubuntu baseline CI

[Foundation CI](https://github.com/smatthias/terratec/actions/runs/47697713996)
and [Container CI](https://github.com/smatthias/terratec/actions/runs/47697714006)
passed for commit `6212ba4`. On the Ubuntu 22.04 x64 runner with Node 22.23.5,
32-wall geometry measured 4.85 ms median and 7.4 ms p95 over 20 requests.
The 31-day, 128-job preview took 20.1 ms. The stalled-core response arrived
after 5003.8 ms. Peak Node RSS was 88,468 KiB. All input preservation and
storage recovery checks passed. The [workspace artifact](https://github.com/smatthias/terratec/actions/runs/47697713996/artifacts/16007124224)
contains the runtime report.

## Accepted CI regression budgets

These thresholds apply to the existing loopback fixtures. They allow for
runner variation and are deliberately above the first Ubuntu measurements.

| Metric | Ubuntu observation | Maximum in the drill |
| --- | ---: | ---: |
| 32-wall geometry p95 over 20 requests | 7.4 ms | 75 ms |
| Schedule preview, 31 days and 128 jobs | 20.1 ms | 200 ms |
| Combined Node process peak RSS | 88,468 KiB | 196,608 KiB (192 MiB) |

The report includes the measured value, threshold, and any exceeded budgets.
Exceeding a threshold fails the drill while preserving its JSON output for CI.
These limits apply to these fixtures and the measured Node process. Production
response times, concurrent load, browser memory, and native-child memory
remain outside this measurement.

The budget-enabled [Foundation run](https://github.com/smatthias/terratec/actions/runs/47704183866)
and [Container run](https://github.com/smatthias/terratec/actions/runs/47704183841)
passed for commit `ec30b16`. Ubuntu measured 5.2 ms geometry p95, 34.3 ms
preview time, and 87,884 KiB peak Node RSS. No budget was exceeded. The
[workspace artifact](https://github.com/smatthias/terratec/actions/runs/47704183866/artifacts/16010664001)
retains the results.

## Acceptance

R14 is accepted against `ec30b16` for the single-user Ubuntu 22.04 x64 and
Node 22 deployment baseline and the bounded loopback fixtures above. The
accepted checks cover project input limits, native timeout, storage failure
and recovery, and fixture latency and Node RSS. R17 reruns the checks on the
integrated release source.
