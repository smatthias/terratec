# Acceptance reporting and regression checkpoint

Source inspected: `5875a8ef439c1a7c82050321c244e7e1aa42f1e0` on `feature/toolset`.
This checkpoint reconciles existing acceptance records; it does not accept a new
finish package or replace R17's final integrated release gate.

## Reporting correction

The numbered finish table records R02–R07 and R10–R14 as accepted: **11/18
(61.1%), with 7 remaining**. ROADMAP.md still said 3/18 and the checklist's
introductory status sentence still described only R02–R06 as accepted. Those
summaries are corrected; historical dated log entries retain their original counts.
The inherited 95% milestone estimate remains frozen, as required by R01.

`npm run check:finish-plan` derives counts from the numbered package rows and
checks both current summaries. It runs before `npm test`. Manual negative checks
confirmed rejection of a stale counter, an acceptance-state/count mismatch and a
duplicate package ID. The checker does not assign acceptance or infer product choices.

## Fresh local verification

Runtime: Linux x64, Node 24.24.0, GNU C++ 14.2.0, CMake 4.5.1. This is a local
regression environment, not new Ubuntu 22.04 / Node 22 platform acceptance.

| Check | Result |
| --- | --- |
| Native CMake build and CTest | 8/8 pass |
| Node suites | 892/892 pass |
| Production build and bundle limits | Pass; entry 196.6 kB, initial 882.7 kB, total 1314.3 kB |
| Runtime and fault-recovery drill | Pass; no exceeded budgets; malformed/oversized input and storage-fault recovery preserve records |
| Release archive/checksum validation | Pass |
| Extracted installation/restart/replacement/offline recovery | Pass |
| Source and extracted-package browser execution | Local environment blocked: system Chromium binary missing; pinned-browser download returned HTTP 403. Use Foundation CI for browser evidence. |

Runtime drill observed native timeout recovery at about 5.0 s, 32-wall geometry
p95 5.5 ms, 31-day/128-job scheduling preview 18.3 ms and peak Node RSS 73,680 KiB.
These are measurements of the existing bounded fixtures, not general production
performance promises.

## Remaining decisions and gates

R08: Stripe draft scaffolding exists, but provider confirmation, mappings and real
sandbox acceptance are still open. R09: the local proposal producer is not a live
provider integration; provider/access choice remains open. R15/R16 require the
named machine/operator and pilot. R17 remains open until its dependency gates are
satisfied; R18 requires product acceptance and explicit publication approval.
