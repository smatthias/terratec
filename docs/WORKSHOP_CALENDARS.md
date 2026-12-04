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
