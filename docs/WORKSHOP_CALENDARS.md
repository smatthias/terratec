# Workshop calendars and working-day estimates

Workshop capacity planning supports an optional saved working calendar per
workshop. Enable **Use working calendar**, choose working weekdays and enter
closed dates separated by commas or spaces. Enabling the draft selects Monday
through Friday; nothing applies until **Save workshop capacity** succeeds.
Calendars require at least one unique weekday and allow up to 32 unique real
YYYY-MM-DD closure dates. Dates use UTC calendar arithmetic, independent of
browser/server timezone and daylight saving. No public holidays are inferred.

Calendar settings persist beside sheets/day using the capacity store's existing
atomic save and expected-revision checks. Invalid calendars and stale saves do
not overwrite the previous record. Records without calendars keep their legacy
due-date utilization behavior. The API retains its 16 KiB request limit.

## Capacity buckets

Assigned and in-production jobs still reserve their full sheet count on their
due date. With an explicit calendar, a non-working weekday or closed date has
zero capacity: the table labels it **Closed day**, withholds utilization rather
than dividing by zero, and flags positive reservations as over capacity. Undated
work remains unscheduled. Unknown workshop capacities remain unknown.

## Duration estimates

A separate read-only table uses the saved capacity and calendar. Working days
are `ceil(full sheet count / sheets per working day)`. Starting at the due date,
it counts eligible dates backwards, skipping non-working weekdays and closures.
A closed due date rolls back to the last eligible finish date. Active jobs and
proposed assignments are included; completed/cancelled jobs are excluded, and a
candidate already active is not counted twice. Names match case-insensitively
with surrounding whitespace removed.

The status is explicit for unknown capacity, missing calendar, missing/invalid
date, no sheet work and dates outside the bounded look-back. No calendar is
silently inferred for old settings. Zero sheets means no estimated sheet work,
not no labour or production. In-production jobs use their full sheet counts;
remaining work is not inferred. Search is bounded to 3660 calendar dates.

Estimates are independent and can overlap. They do not reserve days, share
capacity across jobs, estimate hours or account for machine/operator availability.
Due-date buckets retain all reservations instead of pretending an advisory
estimate is an allocated production schedule. The separate shared-capacity preview below handles daily sheet sharing; saved
confirmed reservations remain a follow-up.

## Shared-capacity allocation preview

Enter an explicit **Allocation start date** to build a read-only forward plan.
No current date is silently assumed. The UI considers 366 calendar dates from
that start. The shared planner supports a bounded 1–3660 date horizon and at most
2000 existing active jobs plus one proposed candidate.

Each workshop's open dates have one shared saved sheets/day limit. Existing
in-production work goes first, then assigned jobs by ascending due date and
binary stable job ID. Undated jobs follow dated jobs within that priority.
The candidate is appended after incumbents so previewing proposed work cannot
displace them. An already-active candidate is deduplicated. Completed/cancelled
jobs are excluded; unknown capacity/calendar or invalid due dates do not receive
invented slots. Workshop names match case-insensitively with trimmed whitespace.

Jobs split across available days and share leftover daily sheet slots. Tables
show per-job allocations and each day's total against capacity. Completed
allocations are labelled on-time, late or undated. Partial/out-of-horizon work
retains an explicit unallocated sheet count; partial work has no claimed finish
date. Zero sheets is labelled no-sheet-work. The same validated inputs give the
same plan independently of input ordering.

This uses full sheet counts, including in-production jobs; it does not infer
remaining progress, labour hours, operators or machine sequences. It neither
saves reservations nor changes workflow, assignments or due dates. The legacy
due-date buckets and independent duration estimates remain separate views.

## Reviewed allocation snapshots

The preview now has a separate **Reviewed allocation snapshot** panel. Assign
proposed work first, review the active-job preview, enter a reviewer name and
choose **Save reviewed allocation**. The server independently recomputes the
plan from its current job register and saved capacity; submitted preview rows
are never trusted. Saving does not alter jobs, due dates or live machine slots.
Partial/late plans retain their labelled state in the saved snapshot.

The snapshot stores normalized active job facts (including job revisions and
update times), capacity revision/settings, the explicit start/horizon, a source
SHA-256 and the recomputed plan. Reload displays the saved plan independently of
the current preview. If active jobs or capacity changed, it is marked stale.
Unrelated inactive jobs do not affect its source identity. The reviewer name is
user-entered metadata, not authenticated sign-off.

`GET /api/workshops/allocation` returns the last saved record, its revision and
current stale flag. `PUT` accepts expectedRevision, reviewer, startDate,
horizonDays and sourceSha256 (4 KiB request bound). Concurrent saves in the same
server process are serialized. A stale record revision or changed source rejects
with HTTP 409; invalid input rejects with 400. Saved records are limited to
2 MiB. Source inputs are rechecked before atomic replacement. Job/capacity files
are separate: this is not a cross-process lock or a multi-file transaction, and
reload checks freshness again.

Read/replay failures return HTTP 422 and preserve the original file. Storage
diagnostics report `ALLOCATION_INVALID`; corrupted records are not silently
replaced. The allocation lives in `workshop-allocation.json` beside capacity
settings. The packaged recovery smoke verifies it after restart, application
replacement and offline data-directory backup recovery. It is not part of a
single-job export. Portable archive export and read-only verification are available below.

## Portable allocation archives

**Export allocation archive** packages the loaded saved plan, revision, reviewer
and timestamp as `terratec-allocation-archive` v1 with an SHA-256 checksum. The
runtime stale flag is excluded: freshness depends on the receiving source, not a
saved claim. Export validates snapshot replay first and uses compact JSON with a
3 MiB file limit. Old but internally consistent plans can be exported.

**Verify allocation archive** checks strict envelope fields/version, checksum,
metadata and full allocation replay. It reports consistency separately from
whether the loaded job register/capacity inputs match. Changed sources are
**stale**; offline checks without a source are **unchecked**. Verification never
imports data, replaces the saved plan or changes assignments/capacity. Failure
clears the previous report; source changes discard stale asynchronous results.
Reload jobs and capacity before relying on the comparison's freshness. Checksums
and reviewer metadata do not establish authorship or production feasibility.

```
npm run check:allocation-archive -- archive.json
npm run check:allocation-archive -- archive.json --source source.json --require-current
```

The optional source file contains `{jobs: [...], capacity: {revision, workshops}}`
using the same job summaries and saved capacity as the planning API. CLI reads
are bounded to 3 MiB regular files and never modify input files. Exit 0 means
consistent; with `--require-current`, it also requires a matching supplied source.
Stale context normally remains a valid, consistent archive; strict current-source
checks fail with exit 1 and include the report in JSON stderr. Invalid archives
also return 1, and bad arguments (including strict mode without a source) return
2. Use `node scripts/check-allocation-archive.mjs` directly for clean JSON stdout.
