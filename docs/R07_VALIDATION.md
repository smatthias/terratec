# R07 resource scheduling validation

The Workshop job register supports machine and operator calendars, saved reservations, and a read-only scheduling preview. The current model uses UTC working weekdays and closure dates, paired machine and operator reservations, and half-open minute intervals within one day. Preview callers provide daily work windows, remaining minutes, and job priority. Work can split across open time slots. The preview reports the source revision, scheduled minutes, unallocated minutes, and unavailable resources.

| Check | Evidence |
| --- | --- |
| Save and reload | Production browser regression creates a router, an operator, a closure date, and two adjacent reservations. Reopening the panel reloads the saved schedule. |
| Overlap and stale revision | A conflicting draft leaves the stored revision and reservations intact. After a competing save, the UI discards the stale draft, reloads the new revision, and successfully saves the corrected reservation. |
| Partial and unschedulable work | With 08:00–08:45 reserved, a 30-minute request ending at 09:00 reports 15 minutes planned and 15 remaining. Ending the window at 08:45 reports all 30 minutes remaining. |
| Sheet-capacity compatibility | The browser regression deep-compares the existing capacity settings and reviewed allocation snapshot before and after the resource scheduling workflow. |
| Restart and recovery | The API regression recreates the server using the same data directory and reproduces the same preview. A damaged schedule returns 422, preserves the file, and appears in storage diagnostics. Restoring the previous bytes and restarting reproduces the original preview. |

Run `npm test`, then `npm run build` and `npm run test:browser:production`. The browser suite writes `test-results/workshop-resource-schedule.json` and `test-results/workshop-resource-schedule.png`. The Foundation workflow retains `test-results/` as a CI artifact.

## Fixed-source CI evidence

Both workflows passed for [commit 8391ef8](https://github.com/smatthias/terratec/commit/8391ef8efd681cf13d5cd21837dc35b49e875b04).

- [Foundation checks](https://github.com/smatthias/terratec/actions/runs/47674614573) passed the production browser regression. The [workspace artifact](https://github.com/smatthias/terratec/actions/runs/47674614573/artifacts/15998487032) retains the browser evidence.
- [Container checks](https://github.com/smatthias/terratec/actions/runs/47674614655) passed. The [container artifact](https://github.com/smatthias/terratec/actions/runs/47674614655/artifacts/15998062606) retains smoke and recovery evidence.

## Accepted scope

R07 is accepted for one workshop served by one TerraTec process. Each reservation pairs one named machine with one named operator. Calendars use UTC weekdays and closure dates. Operators supply planning windows, remaining work, and job priority. Actual workshop participation and the end-to-end operational pilot remain tracked under R16.

Writes are serialized by data path within one server process.
