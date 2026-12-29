# TerraTec progress

**Finish plan: 18 work packages total, 12/18 accepted, 6 remaining.** This counter measures final acceptance, not absence of implemented functionality. A package can span several development batches. The current counter is checked by `npm run check:finish-plan` before Node tests. See [the reporting and regression checkpoint](BATCH_VALIDATION_2026-12-19.md).

Run `npm run check:finish-plan -- --board` for current acceptance, recent engineering
work and outstanding dependencies. Generate an interactive snapshot with
`node scripts/check-finish-plan.mjs --html > acceptance.html`. See the
[R01 scope register](RELEASE_BASELINE.md) for product decisions.

R01 was accepted on 22 December 2026 after the Genmitsu 4040-PRO selection
and review of all nine decisions. R08, R09 and R15–R18 remain open.

## Release preparation · Batch 3

**Phase IV Chromium interaction coverage and retained CI validation.**

    npm run test:browser:phase4

The focused browser suite exercises delivery capacity and risk filtering,
allocated margin coverage, price targets and discounts, common-job comparisons,
empty-cohort warnings, stress cost bridges, native form reset and the validation
report's actual JSON download. It records six workflow outcomes, the source
revision, Chromium version, script errors, external requests and synthetic
screenshots. Mobile validation rendering is retained as a screenshot.

Foundation CI now runs the focused suite after Chromium installation and retains
its output under workspace-screenshots. A separate 50-job-per-scenario Phase IV
consistency report is generated on that same CI revision. These checks cover
source-generated synthetic dashboards; the existing extracted-package and full
production-browser suites remain separate.

The prior 71fc83c revision passed Foundation 52521433831 and Container 52521433715,
including the existing browser suites. Local Chromium unavailability did not
mean those CI suites were absent. This increment adds the previously missing
Phase IV dashboard coverage. R17 remains open because the provider, physical
trial and pilot prerequisites still need evidence. Acceptance remains
**12/18 (66.7%)**.

## Release preparation · Batch 2

**Offline provider-kit preflight.** Check a prepared directory before provider
execution:

    npm run providers:preflight -- /private/provider-kit
    npm run providers:preflight -- /private/provider-kit --require-ready

The check validates bounded kit inputs, distinct replay/recovery identities,
agreement with the source project, explicit sandbox mappings and current
configuration presence. Missing operator inputs are pending; corrupt or mismatched
inputs fail. Strict mode exits unsuccessfully until all checks pass. Files remain
unchanged, no requests occur, and reports omit credentials and raw provider data.
The command is also included and smoke-tested in extracted release archives.

A ready result is only preparation for operator review, not verification of keys,
provider access, storage writability or real-run evidence. Formal acceptance
remains **12/18 (66.7%)**. R08 and R09 remain open.

## Release preparation · Batch 1

**Offline provider acceptance kit.** Real R08/R09 runs need private credentials
and explicit sandbox mappings. Prepare fresh synthetic inputs with:

    npm run providers:prepare -- --out /private/new-provider-kit --synthetic

The new private directory contains a source project, OpenAI instruction,
separate Stripe replay/recovery packets, mapping template, manifest and operator
README. Both packets are verified locally; fresh job and quote identities avoid
reusing another kit's export keys. Null account, customer and tax placeholders
require explicit operator choices. No provider request, real customer acceptance
or live workspace edit occurs. Credentials are not included. Existing directories
are refused. The command is also shipped and tested in extracted release archives.

Phase IV engineering remains complete. Formal acceptance remains **12/18 (66.7%)**;
R08 and R09 require actual provider runs and operator evidence before closure.

## Phase IV · Batch 10 of 10

**Consolidated simulation validation.** Phase IV engineering batches are
complete. Open **Phase IV validation** in the temporary baseline workspace.

    npm run demo -- --scenario phase4 --count 50
    npm run check:phase4 -- --seed workshop-01 --count 50

The report generates eleven independent snapshots covering the baseline,
gap filling, flexible optimization, nesting, maintenance, inventory, delivery,
margins, pricing, comparison and stress scenarios. Ten consistency checks
verify source preservation and the main cross-scenario accounting identities.
Only the optimization scenarios may change the saved resource schedule.
Other saved jobs, quotes and bookings must match the baseline exactly.

The dashboard shows check outcomes, the source seed and job count, scenario
snapshot digests and all 18 formal release stages. Download the same report
as JSON. The CLI prints JSON and exits unsuccessfully when a consistency
check fails. It records GITHUB_SHA when available; local reports explicitly
leave the revision unrecorded otherwise. The failed-only filter does not
change the report.

This is an initial synthetic snapshot, not monitoring of later workspace
edits, a replacement for full tests or browser verification, physical trial
evidence or release approval. The workspace holds the baseline fleet;
individual scenario commands remain available for interactive comparisons.
Formal acceptance remains **12/18 (66.7%)**, with R08, R09 and R15–R18 open.

## Phase IV · Batch 9 of 10

**Production and freight cost stress testing.** Open **Cost stress testing**
in the temporary simulation.

    npm run demo -- --scenario stress --count 50

Raise quoted production costs by 0%, 10%, 20%, 50% or 100% and allocated
freight by 0%, 25%, 50% or 100%. Change the margin target and discount to
review suggested prices under stress. Production stress covers all quoted
materials, hardware and labour. Each job's revalued costs round to whole
cents, halves upward; freight is revalued after allocation and does not
represent a recalculated carrier invoice.

Delivery bookings, quote prices and the selected cohort stay fixed while
cost stress changes. The contribution decrease exactly reconciles to
production and freight increases. Jobs without delivery costs keep their
contribution and price suggestions pending, outside totals. Switching
vehicles may change the cohort. Suggested prices remain hypothetical and
use batch 7's target and rounding rules. Filters expose loss-making and
pending jobs; reset restores the default 10% production and 25% freight
increases. Existing cost exclusions and synthetic delivery assumptions
apply. Saved fleet jobs, quotes and bookings remain identical. Formal
acceptance remains **12/18 (66.7%)**.

## Phase IV · Batch 8 of 10

**Like-for-like scenario comparison.** Open **Scenario comparison** in the
temporary simulation.

    npm run demo -- --scenario comparison --count 50

Compare eight- and sixteen-unit vehicles with 0% and 10% discounts against
the same margin target. Every money total covers only the intersection of
jobs with freight costs in both vehicle plans. Full-plan costed and pending
counts remain visible. Coverage lists distinguish common jobs, jobs costed
only in either vehicle plan, and jobs pending in both. The selected-scenario
table exposes every common job's freight, revenue and contribution.

Quote identities and production costs must match across vehicle plans.
Freight retains the original full-plan allocation: excluding jobs from the
report does not remove trips or replan delivery. No common jobs produces
an explicit warning rather than a claimed advantage. Suggested prices use
batch 7's target and rounding rules, not a forecast of customer acceptance.
The comparison does not select an automatic winner. Controls and reset
operate entirely in the page. Saved fleet jobs, quotes and bookings remain
identical. All existing cost exclusions and synthetic delivery assumptions
apply. Formal acceptance remains **12/18 (66.7%)**.

## Phase IV · Batch 7 of 10

**Pricing sensitivity and margin targets.** Open **Pricing sensitivity**
in the temporary simulation.

    npm run demo -- --scenario pricing --count 50

Compare vehicle capacities, contribution targets from 0% to 50% and
illustrative discounts from 0% to 50%. Suggestions cover quoted production
and allocated freight costs after discount. The target is contribution as a
share of discounted revenue, before tax. Revenue rounds to the nearest cent,
halves upward; suggested list prices conservatively round up in two steps
and never reduce the original quote. Positive targets require positive revenue.
All intermediate price calculations use integer arithmetic.

Jobs without delivery costs keep suggestions pending and remain outside
covered totals. Changing vehicles can change the covered cohort. The table
compares current and suggested revenue and contribution; filters and reset
operate entirely in the page. These are quote-only scenarios, not a forecast
of customer acceptance, actual profit or cash. Additional rework, overhead,
penalties, tax and collection risk remain excluded. Saved fleet jobs, quotes,
and bookings remain identical. Formal acceptance remains **12/18 (66.7%)**.

## Phase IV · Batch 6 of 10

**Delivery costs and estimated job margins.** Open **Delivery costs and margins**
in the temporary simulation.

    npm run demo -- --scenario margins --count 50

Compare eight and sixteen sheet-equivalent vehicles. Each trip's €120 pre-tax
cost is allocated to its jobs in proportion to source sheets. Largest remainders
assign whole cents exactly, with job IDs breaking ties. The table shows quoted
revenue, quoted production cost, contribution before and after freight, and
jobs below the 15% revenue target. Unscheduled jobs keep freight and contribution
pending and remain outside covered totals. Vehicle choices can change the
covered cohort, so total contributions are not a like-for-like comparison.

This extends batch 5's synthetic dispatch assumptions and quality release.
Quoted production cost excludes additional rework, overhead, late penalties,
tax and collection risk. Figures are estimates, not actual profit or receipts.
Saved jobs, quotes and fleet bookings remain identical. Formal acceptance
remains **12/18 (66.7%)**; no external release evidence is generated.

## Phase IV · Batch 5 of 10

**Delivery planning simulation.** Open **Delivery planning** in the temporary demo.

    npm run demo -- --scenario delivery --count 50

Compare vehicles with eight or sixteen synthetic sheet-equivalent load units.
Jobs become eligible after simulated production, inspection and any rework.
Each workshop gets one departure at 09:00 UTC per calendar day for seven days,
including holidays. Trips take four hours and cost €120 before tax for either
vehicle. Jobs remain whole and stay at their workshop. Earliest due dates
have priority; smaller ready jobs may fill space when an earlier job cannot fit.

The table shows quality release, departure, arrival, exclusive midnight due date,
and late or unassigned jobs. Unfinished production, oversized loads and exhausted
departure windows remain explicit. Source sheet counts are planning proxies,
not measured cargo volume, weight or fit. This is a deterministic synthetic
comparison without routing, carrier contact, saved dispatches or delivery
confirmation. Saved fleet jobs and resource bookings remain identical.
Formal acceptance remains **12/18 (66.7%)**; simulation adds no release evidence.

## Phase IV · Batch 4 of 10

**Inventory and supplier management.** Open **Inventory and suppliers**
in the temporary simulation.

    npm run demo -- --scenario inventory --count 50

Compare no orders, lowest delivered cost and delivery-first purchasing.
Use the day slider to replay receipts and issues. Apply up to three days
of delay after selecting suppliers. Expand a stock row for pack prices,
delivery fees, reserve quantity and the jobs requesting sheets.

Each workshop orders separately on 21 December 2026. Opening balances
and three supplier catalogs are synthetic. Each stock group has a
two-sheet reserve. Demand uses original job sheets on the first booking
date or the due date when no slot exists. The delivery-first strategy
limits offers to those reaching the first shortage on time, or the
earliest arrival if all are late. The existing procurement planner
then compares pack quantities and consolidated supplier delivery fees.

Daily receipts precede issues. Late arrivals fill the backlog while
missed original dates remain visible. Inventory uses quoted sheet rates.
Totals exclude tax. No supplier is contacted and no real stock changes.

## Phase IV · Batch 3 of 10

**Simulated machine maintenance.** Open **Machine health** in the demo.

    npm run demo -- --scenario maintenance --count 50

The forecast counts all booked minutes as machine use. Seeded starting
counters and a synthetic wear model estimate the chance of at least one
failure over two days. The hourly hazard is 0.002 plus 0.07 times squared
tool use and 0.02 times squared service use, expressed as fractions of
20 and 100 hours respectively. The model integrates hazard over booked
time and converts it to probability with one minus exp(−hazard).

At 80% of either interval the demo flags a machine. In threshold order,
it proposes the earliest open 45-minute slot before that point, allowing
one technician per site from 07:00 to 20:00 UTC. At most one visit per
machine resets both counters. The dashboard identifies unresolved and
repeat crossings. It compares expected downtime costs for one four-hour
interruption at €90/h, subtracting €45 per visit from estimated savings.

These assumptions have no physical calibration. The dashboard uses no
telemetry, issues no machine instructions and leaves bookings unchanged.

## Phase IV · Batch 2 of 10

**Workshop material nesting.** Open **Material nesting** in this temporary demo.

    npm run demo -- --scenario nesting --count 50

Compare separate jobs, sequential reuse of rectangular offcuts and joint
nesting across compatible jobs. The preview groups by workshop, material,
thickness, sheet size, trim, kerf, rotation permission and quoted unit
price. It chooses the fewest new sheets per group, preferring sequential
reuse on ties. The grain switch disables rotation on both sides.

Sequential reuse follows input order and considers up to 100 of the
largest remaining rectangles with both dimensions at least 100 mm.
Each used rectangle is retired before its child rectangles are considered.
The drawing maps those cuts back onto the original sheet. Reuse counts
include only the selected layout. Unused area includes reusable stock,
trim and kerf. Savings exclude labour, handling and schedule changes.
This is a synthetic planning comparison. It does not reserve physical
stock, alter orders or generate machine instructions.

## Phase IV · Batch 1 of 10

**Automatic production optimization.** From a built checkout, run either
scenario and open **Production optimizer** in the temporary workspace.

    npm run demo -- --scenario fill --count 50
    npm run demo -- --scenario optimize --count 50

Both start with the same recovered fleet. Fill preserves all reservations.
Optimize can reassign partially booked work within a workshop and leaves
fully booked jobs intact. The original fleet and recovery reports remain
available for comparison. The resource schedule holds the selected plan.

Each site tries three due-date tie breakers (shortest remaining time,
fewest qualified pairs and highest quote). The greedy planner ranks plans
by fully booked jobs, then minutes used, then newly covered quote value.
Flexible plans must match or exceed the minutes booked by gap filling.
Review **Only jobs losing time** before interpreting the gain. This is
offline planning with known incidents and no changeover overhead. It
does not dispatch machines or certify completion or delivery.

## Phase III · Batch 10 of 10

**Validation and evidence dashboard.** Phase III engineering is complete.
Open **Business scenarios → Validation and evidence** in the business demo.
The dashboard checks the initial synthetic workspace against its seed file
hashes, order identities, schedule, recovery totals, quality history and
payments. It does not monitor edits made after launch.

Clear the outstanding filter to see all 18 formal stages. Dependencies
and required evidence come from the acceptance board. Simulation results
cannot promote a release stage. The JSON download includes the seed,
count, manifest digest, validation outcomes and acceptance snapshot.

Run `node scripts/demo-evidence.mjs` after building the native core to
generate a fresh 50-enquiry report. CI retains `validation.html` and
`validation.json` in the workspace-screenshots artifact alongside the
separate benchmark results. Failed simulation checks return a nonzero
exit status. The report identifies the CI revision when available.

## Phase III · Batch 9 of 10

**Interactive demonstration controls.** Run the business demo and open
**Business scenarios → Scenario controls** or the printed controls URL.

    npm run demo -- --scenario business --seed workshop-01 --count 12

Choose 12, 25, 50 or your launch count. Compare the original fleet with
no additional outages, mixed incidents or machine failures at every busy
site. Outages last one, three or six hours. Existing calendar closures
remain in force. Each change of demand or outage restarts production.

Play at one hour, four hours or a day per second, drag the time slider,
or jump to production end and financial close. Rewind keeps the settings.
Reset all restores the launch count, mixed three-hour incidents, 30%
deposit and no delay. The full-schedule recovery figure stays fixed while
the clock updates production, delivery, cash and profit.

Deposits apply to all accepted orders before production. A collection
delay shifts only scheduled balance receipts. Amounts still unpaid at
close remain outstanding. Production profit includes reinspection labour.
Alternatives are precomputed from the same seed in temporary demo storage.
Controls operate entirely in the browser and leave saved jobs, invoices
and the original views unchanged. These are synthetic scenarios.

## Phase III · Batch 8 of 10

**Performance and scale tests.** After building the native core and running
`npm run build`, use `npm run --silent bench:business` to print the JSON
report. Foundation checks retain it as `test-results/business-scale.json`.
Run on an otherwise idle machine for comparisons.

| Profile | Workspaces × jobs | Clients | Route p95 | Planning / recovery p95 | Peak RSS |
|---|---:|---:|---:|---:|---:|
| Small | 1 × 12 | 1 | 150 ms | 60 / 40 ms | 256 MiB |
| Full | 1 × 50 | 4 | 400 ms | 150 / 80 ms | 384 MiB |
| Parallel | 4 × 50 | 8 | 600 ms | 150 / 80 ms | 512 MiB |

Each profile runs in a fresh Node process with temporary seeded workspaces.
Peak resident memory includes setup, the API servers and their local clients.
After warmup, clients cycle through customers, projects, jobs, sales and
management, checking identities and sales totals. Each route has at least
20 samples. Latency includes response parsing. Throughput includes checks.
The scheduler separately replays the first workspace's accepted orders 20
times after warmup and verifies backlog and recovery totals.

The full run exits unsuccessfully on incorrect responses or exceeded
ceilings. These broad limits detect large regressions on shared runners.
They describe synthetic loopback reads and exclude external network
latency, concurrent writes and physical workshop operations.

## Phase III · Batch 7 of 10

**End-to-end business scenarios.** Run the connected simulation.

    npm run demo -- --scenario business --seed workshop-01 --count 50

Open **Business scenarios** and expand a customer to trace the enquiry,
design review, quote decision and subsequent events. In each seven
enquiries the fifth awaits a response and the
seventh declines. Only accepted quotes receive orders and workspace
reservations. The fleet view shows original bookings. Recovery applies
before the production replay, inspections and delivery. A repair adds
55 minutes of simulated labour including reinspection.

The workshop planning date is 23 December 2026. Sales close on 12 January
2027 to include the 30-day payment cycle. Orders collect a 30% deposit.
Only delivered jobs can collect a balance, with every third order starting
from the first left partially paid. The action filter includes unanswered
quotes, capacity shortages and unpaid deliveries. Figures are synthetic,
remain fixed after manual edits and do not constitute release evidence.

## Phase III · Batch 6 of 10

**Failure injection and recovery.** Run the synthetic workshop drill.

    npm run demo -- --scenario recovery --seed workshop-01 --count 50

Open **Workshop recovery** and expand the incident log. Each busy site
loses its first booked machine, operator or stock material for three hours
starting midway through the first booking. The site number selects the
incident type. Work outside each outage stays booked. The scheduler tries
to replace only interrupted minutes, in due-date order, after the last
retained segment for that job. It picks one compatible local pair with
the most free minutes before the deadline. This greedy policy assumes
immediate handover and no extra setup or scrap.

The fleet view preserves the original schedule. The workspace contains
the replacement reservations. Outages apply only during generation.
The report stays fixed after manual changes. Exposure is the full pre-tax
quote value of previously fully scheduled jobs that lose time. A quote
leaves exposure only when all its lost minutes are restored. No lost
revenue, downtime expense or payment is posted. This drill provides no
physical release evidence.

## Phase III · Batch 5 of 10

**Commercial and financial simulation.** From a built source checkout run

    npm run demo -- --scenario commercial --seed workshop-01 --count 12

Open **Orders and cash flow** in the demo banner. The scenario converts
accepted portfolio quotes into workspace orders. Every third order starting
with the first receives a 5% discount. The simulation applies 19% tax after
discount, collects 30% upfront and schedules the balance for day 30.
Every third order remains partially paid. Other completed orders settle
on their due dates. Unfinished work has estimated costs only. Completed
work includes materials, hardware, labour, machine time and incidentals.

The initial snapshot on 23 December 2026 stays fixed after workspace edits.
Filter overdue invoices or switch between six-week collection assumptions.
The base case recovers overdue amounts in week two. The delayed case omits
them and shifts other receipts by 14 days. Both charge all estimated
unfinished production costs in week one. Cash changes exclude opening
balances, tax remittances and new sales. Invoice schedules are synthetic
and local. No external billing or payment service is used.

## Phase III · Batch 4 of 10

**Manufacturing lifecycle simulation.** Run the replay from the source checkout.

    npm run demo -- --scenario lifecycle --seed workshop-01 --count 50

Open **Production replay** from the temporary workspace. Play, step through
events or drag the clock. Select the filter to isolate quality holds, delays
and missing capacity. The clock reads the original fleet bookings. The
workspace stores final job and inspection records and stays unchanged
when you rewind. Use demo:seed with the same arguments to retain the data.

Only booked minutes count. After setup, each started 32-minute sheet cycle
issues stock in manifest order. Unfinished jobs cannot ship. Each workshop
has one independent finishing bench operating around the clock in finish
order. Inspection takes two minutes per component with a ten-minute minimum.
A simulated defect adds 45 minutes for repair and ten for reinspection.
Transit takes four hours with a possible twelve-hour delay. Job IDs determine
defects and delays reproducibly. Arrival at or after midnight UTC following
the due date is late. These synthetic events provide no release evidence.

## Phase III · Batch 3 of 10

**Virtual workshop fleet.** Run the demo with its synthetic fleet scenario.

    npm run demo -- --scenario fleet --seed workshop-01 --count 50

Open **Virtual fleet** in the demo banner, then select **Only workshops
with unfilled time** to inspect shortages. In the workspace, open **Workshop
job records → Resource schedule** to inspect generated reservations. Choose
23 or 24 December 2026 UTC for the planning date. The management dashboard
measures sheet load by due date separately from these timed reservations.

The fleet contains ten workshops, each with Compact, Standard and Wide
virtual CNC machines and two operators. Early shifts run 07:00–15:00 UTC
and late shifts 12:00–20:00 UTC. The generator matches stock dimensions
and material to machines and checks operator qualifications. It processes
active jobs in due-date order, selecting one machine and operator per job
to minimize unfilled time, then preferring the earliest finish. It may split
work across days. It does not book work beyond the due date.

The initial snapshot compares the same demand with and without full-day
maintenance, breakdowns and leave. Workload is a synthetic estimate of
30 minutes per job plus 32 per sheet and 4 per panel. The separate comparison
uses identical shifts, capabilities and priorities. The chosen plan and
calendar closures are saved in the temporary resource schedule. Shift and
capability checks apply to generation only. Manual schedule edits do not
recompute the fleet snapshot. No physical machine readiness is implied.

Use demo:seed with the same arguments for retained fixtures. The initial
synthetic.json includes per-job results, unfilled minutes and resource
profiles. The basic and portfolio scenarios remain separate.

## Phase III · Batch 2 of 10

**Customer portfolios and project histories.** Start the optional scenario
from a source checkout with dependencies installed and the native core built.

    npm run demo -- --scenario portfolio --seed workshop-01 --count 12

The launcher prints the workspace and portfolio URLs. Use **Customer portfolios**
in the demo banner to inspect the initial snapshot. Open the corresponding
DEMO name in Saved projects, then choose History to compare the room survey,
initial layout and latest layout. The blocked project deliberately withdraws
its initial cabinet. Each final version matches its job manifest.

The default portfolio models four customers across 12 projects from January
2025 to December 2026. Residential customers furnish one or two cabinets per
room and commercial customers plan three or four. Each account keeps its
material preference and contact across visits. Eight of 11 quotes are marked
accepted. Quote values exclude tax and are separate from orders and payments.
The snapshot stays fixed while you edit the workspace.

The count is the number of projects (1–50). Each group of three shares one
customer. A partial final group works too. For retained test data, run

    npm run demo:seed -- --scenario portfolio --count 50

The generated synthetic.json includes customer IDs, projects, job and quote
links, decisions and amounts in EUR cents. The basic scenario remains the
default. All demo records are synthetic and outside release acceptance.

## Phase III · Batch 1 of 10

**Synthetic data generator.** After installing dependencies and building the
native core, run the following command from the source checkout.

    npm run demo -- --seed workshop-01 --count 12

The launcher builds the UI, starts a loopback server on an available port and
prints its URL. Open a DEMO project in Saved projects or go to Workshop job
records → Production dashboard → Management dashboard. Use 2026-12-23 as
the planning date. The default sample has 12 customers, 12 room projects,
12 jobs, 11 quotes and two workshop capacities. An empty room deliberately
blocks one job. Some quotes are marked accepted for simulation. There are
no orders, actual payments or provider calls in the generated dataset.

This server uses a fresh temporary data directory, a separate copy of the
web build and no team review credentials. Ctrl+C or SIGTERM removes its
workspace. Browser storage and downloaded files can remain. Use a separate
browser profile for demonstrations. Do not copy demo records into a live
workspace or use them for production, physical machining or release evidence.

For a retained fixture instead, use the following command.

    npm run demo:seed -- --seed workshop-01 --count 12

The command prints the temporary root. Its data folder is ready for local
tests. The sibling synthetic.json contains the seed, reference date, linked
IDs and initial SHA-256 file digests. Retained fixtures are subject to OS
temporary-file cleanup. Remove the generated root when finished. No output
directory override is supported. Use 1–50 jobs and a seed of 1–48 letters,
digits, underscores or hyphens. The same seed and source revision reproduce
the same initial records. Increasing the count preserves the previous cases.

## Phase II · Batch 15

**M15 — Workshop integration and regression coverage.** The management
dashboard updates after the job register reloads or a sale, payment, cost
entry or capacity change is saved in this workspace. Changes within 120 ms
share a refresh. Requests time out after 15 seconds. Use **Refresh overview**
for changes from other workspaces.

Combine **Search overview** with **Job focus** to narrow the list by job
name, ID or workshop. Clear both filters in one step. Search runs locally.
Totals and **Export overview JSON** always cover all original jobs.
Opening a row loads the latest saved job. During refresh or after a failure,
the last same-date snapshot remains visible with opening and export disabled.
Changing the date clears the old snapshot immediately.

The production browser regression follows an order through actual costs,
automatic dashboard updates, filtered export and reopening the job. The
refresh tests cover overlapping requests, cancellation and retry. This
completes the 15 Phase II feature batches. Release evidence is tracked
independently by the 18-package finish plan.

## Phase II · Batch 14

**M14 — Management dashboard.** In **Workshop job records → Production
dashboard → Management dashboard**, choose the UTC planning date above
the overview. Use **Refresh overview** to reload changes from other workspaces.
Filter the job list for approvals, overdue work or issues and select a job
to open its record. Totals and the JSON export cover all original jobs.
Restored copies are counted separately and excluded.

Project health uses the latest workshop job revision. Open planned jobs
need workshop review. Sent quotes on the latest open revision await a
customer decision. Team design reviews and formal release approvals remain
separate. A job with multiple issues counts once in the attention total.

Workshop load groups all assigned and in-production sheets by due date.
The planning date determines overdue status. Utilization is advisory and
uses configured sheet capacity, including calendar closures. It does not
measure machine hours. Finance spans all order dates and revisions, grouped
by currency. Recorded profit covers only costed orders. Per-job actual profit
requires complete cost coverage. Outstanding balances include tax.

GET /api/management?day=YYYY-MM-DD returns a read-only summary. A corrupt
capacity or sales ledger is reported as unavailable. Refresh after repairs.
The exported snapshot includes job names and financial totals.

## Phase II · Batch 13

**M13 — Automatic review updates and project activity.** Open a shared
review and select **Refresh team review** once to connect. The expanded
panel checks every 15 seconds while visible and idle. Uncheck auto-refresh
to use manual updates. Disconnect clears the token and the current draft.
The server rechecks project access and revision identity on each poll and
returns a short unchanged response when the comparison and activity match.

**Recent project activity** lists the latest 20 saved timeline entries,
newest first. Team feedback belongs to the selected pair. Incoming feedback
and saved history changes display an in-app notice. Check the changes and
select **Mark updates read** before posting. Updates preserve unsent text
on the same pair. A conflicting post requires another successful read.
Changing comparisons starts a new draft. There are no external notifications
or automatic edits to the project. Open the saved project to load new geometry.

## Phase II · Batch 12

**M12 — Shared project reviews.** Save a project with two or more versions.
Open **History → Review revisions → Shared project review**, enter the
project review token and refresh. Reviewers on the same server can exchange
feedback on matching saved versions. Batch 13 adds automatic updates. A stale
post requires refresh and resubmission. Local and imported feedback remain
separate. Team approval has no release authority.

The server disables team reviews by default. For each person and project,
generate a unique random token and its digest on a trusted machine with

    node --input-type=module -e "import {randomBytes,createHash} from 'node:crypto'; const t=randomBytes(32).toString('hex'); console.log(t,createHash('sha256').update(t).digest('hex'))"

Keep the first value private and deliver it to the reviewer securely. Set
TERRATEC_REVIEWERS on the server to a JSON array with one object per token.
Replace the example placeholders with the saved project UUID and second value.

    [{"project":"PROJECT_UUID","author":"Alex","role":"reviewer","sha256":"TOKEN_DIGEST"}]

Use viewer for read access, commenter for comments, or reviewer for comments,
change requests and approvals. Use a unique name per project. Remove a grant
and restart to revoke it. Run one server writer per data directory. Back up
the reviews directory alongside project history. Each comparison allows
200 entries and 512 KiB. Records remain on disk when history is compacted.

Use HTTPS or localhost. This feature controls review access only. Existing
project, history and workshop APIs require a trusted environment. Keep the
whole service behind access controls. No public hosting is configured here.

## Phase II · Batch 11

**M11 — Revision review and feedback.** With at least two recorded versions,
open **History → Review revisions**. The previous and current versions are
selected by default. Preview an older version to set the starting point and
choose a later endpoint to revisit a past comparison. Changes are the net
additions, edits and removals between the two recorded states.

Comment on the revision or a changed element, request changes or approve the
whole revision. Each reviewer's latest local decision counts. A request stays
open until that name approves the revision. Comments leave decisions intact.
Names are self-reported. This is a design discussion, with no release authority.

Reviews use session storage and Web Crypto (HTTPS or localhost). Export JSON
before closing the tab or losing versions to history compaction or rapid edits.
Feedback files contain names, notes, element identifiers, decisions, timestamps
and a comparison fingerprint. Share the corresponding version history separately.
Imports require matching version numbers, timestamps and snapshots. Imported
feedback is advisory, marked separately and deduplicated. Each comparison
supports up to 200 records and 512 KiB. No server synchronization is involved.

## Phase II · Batch 10

**M10 — AI-assisted engineering.** In **Parametric cabinet → Cabinet advisor**,
choose balanced, cost, stock or simplicity and select **Compare layouts locally**.
Each alternative goes through the cabinet generator. Check exclusions, bay
widths, door layout, warnings and hardware before approving a draft. Undo is
available in the open advisor until the draft changes. Drawing-only designs
remain ineligible for CAM. No machine commands or release approvals are issued.

Scores weight the best observed value divided by each option's value for
estimated cost, sheet count, rectangular blank area and panel plus hole count.
A zero value earns full credit. These are relative comparisons across the
listed alternatives. They do not predict machine time or prove a global optimum.
The comparison JSON includes the recipes and any imported opinion.

For an optional paid OpenAI opinion, export the cabinet plan, configure
TERRATEC_OPENAI_API_KEY and TERRATEC_OPENAI_MODEL in the shell and run

    node scripts/review-cabinet.mjs --execute cabinet-plan.json balanced > review.json

This sends option numbers, generated labels, widths, metrics, CAM availability,
scores and the priority. The local review file includes the full source recipe.
Load it in the advisor with the matching plan and priority. Imported opinions
are unverified and cannot apply changes. Provider integration was tested with
simulated responses. Live provider and workshop evidence remain separate.

## Phase II · Batch 9

**M09 — Inventory and procurement.** In **Parametric cabinet → Profile
and stock review → Production planning**, run **Plan production**, then
open **Inventory and procurement**. The forecast uses the new full sheets
after offcut reuse, edging rounded up to whole millimetres, and hardware
counts. Drawer slides are grouped by box depth and side clearance.
Labels are planning specifications. Verify exact fittings before ordering.
Rail estimates are excluded.

Record receipts and issues against the selected stock item with a reference.
Stock starts at zero. Issues cannot take the balance below zero. Set a
minimum to retain after production. Shortage shows uncovered demand,
while the purchase target includes the reserve. Drafting a purchase order
does not consume or receive stock.

Save up to eight suppliers and record price per pack, units per pack and
lead days for each item. The planner compares supplier combinations using
one supplier per line, whole packs and one delivery charge per supplier.
The lowest total before tax wins, with shorter maximum lead time breaking
ties. Missing required offers withhold the total and draft orders.

Data stays in this browser. Export the private ledger and forecast as JSON
for review. Prices are in euro cents. Draft orders are printable HTML with
one section per supplier. No orders are transmitted. Reload procurement
data after edits in another window and rerun production after offcut changes.

## Phase II · Batch 8

**M08 — Digital workshop.** In **Parametric cabinet → Profile and stock
review → Production planning**, run **Plan production** and open **Digital
workshop**. Each stock sheet or offcut is one batch. The numbered cells
represent stock, drilling, routing, finishing and dispatch. Choose a station
and click a cell to move it or swap it with another station. Toggle obstacle
cells to close aisles. A blocked route stops the estimate. Save and load
one layout and its rates in the current browser.

Choose a batch and move the time slider or select a timeline entry to trace
its progress. Routes use the shortest four-way path through free cells.
Each batch skips drilling when it has no holes. Both faces share one drilling
visit. Setup applies once per drilling or routing visit. Router time comes
from the cabinet profile estimate. Finishing time is per panel.

The model assumes all stock is available at time zero, independent transport,
continuous shifts and separate operators. Each processing station serves
arrivals in time order across one to four parallel units. Utilisation divides
busy time by total elapsed time and unit count. Queued minutes sum waiting
across batches. Compare adding one unit or swapping processing stations.
Alternatives are ranked by elapsed time and distance and can be reverted.
They exclude equipment costs, physical machine footprints, aisle congestion
and staff constraints. Export the simulation as JSON for review. No live
reservations, inventory, dispatch or machine commands are changed.

## Phase II · Batch 7

**M07 and M14 — Electrical and plumbing.** In the multi-storey study
open **Electrical and plumbing**. Click the floor diagram to populate
local X/Z coordinates or enter metres directly. Enter height above the
floor and add an outlet, switch, junction, tap, manifold, drain or stack.
Use the storey selector to add points to other levels. Choose a source
on the selected level and a destination of the same system on any level.
Select an existing point before changing coordinates to move it.

Runs follow X then Z on the source level, then change elevation at the
destination. Dashed rings mark vertical connections. Quantities use the
sum of all individual runs, with the study allowance shown separately.
Shared sections are counted for each connection. Duplicating a storey
copies internal runs only. Removing a point or storey removes its links.

**Export study and quantities** saves the editable network. Loading a
study recalculates lengths from the points. Individual floor project files
exclude installations. **Export printable installation plans** creates
an offline HTML drawing set with a route schedule and floor diagrams.

These are conceptual estimates. Placement can extend outside room
footprints. The planner does not verify obstacles, fittings, drainage
fall, electrical capacity, clearances or regulatory compliance.

## Phase II · Batch 6

**M06 — Multi-storey study.** Open **Building floor plan → Whole-building
quantities → Multi-storey study**. The first opening takes a snapshot of
the current project. **Export study and quantities** saves the editable
study with its calculated report. Save before closing the floor plan.
Load the study JSON to resume. Studio project saves do not include it.

Duplicate a floor above the selection or append an existing project file.
Each of up to 12 levels has independent room geometry and opening records.
Offsets move the entire storey. Alignment matches the minimum X and Z
bounds to the level below. One-step undo restores the study snapshot from
before a duplicate, removal, alignment or import. Export a selected floor
as a standalone project to continue room edits. Study offsets, stairs and
roof are separate from that floor project.

Create, resize and remove doors and windows within unlocked rooms.
Connected openings retain the original pairing and must be edited in the
source project. Stacked floors count separately. Overlaps within a floor
withhold combined area, volume and intermediate slab totals.

**M14 — Drawings and quantities.** Review the aligned footprints, front
elevation and straight stair section. Each flight rises by the tallest
room height plus the slab above it. Tread count is one less than riser
count. Roof quantities use the uppermost bounding rectangle with overhang
and a flat, mono-pitch or gable surface. They can overestimate irregular
footprints and omit exposed lower terraces. Slab volumes use the floor
below. No stair or shaft voids are deducted. The allowance applies to
floor, room-facing wall, roof and tread areas. These are planning estimates
without structural, headroom, placement or code verification.

## Phase II · Batch 5

Open **Parametric cabinet → Profile and stock review → Production planning**.
All values describe a local planning scenario. The quote, saved inventory,
machine settings and workshop schedule stay unchanged.

**M04 — Cutter presets and passes.** The library stores up to 50 named
diameter, step and feed presets in this browser. Selecting one also sets
the clearance review diameter. The initial values are examples. Use
**Plan production** after editing. Select a panel and move the depth
slider to inspect successive target depths up to the board thickness.
For the front selected in the profile drawing the slider also moves the
plan-view cursor. Travel uses the outer perimeter plus π times cutter
diameter per pass. Time divides this travel by the entered feed and
excludes drilling, entry, retraction, acceleration and setup.

**M05 and M09 — Material comparison.** Compare the initial clearance
layout with optimised fresh stock. Optionally include existing local
offcuts from the cutting optimizer. The comparison matches wood and
thickness and respects rotation restrictions. Offcut savings compare
against optimised fresh stock at the current sheet price, assigning no
purchase cost to reused pieces. Reload after external inventory changes.
If panels remain unplaced, the planner withholds totals and the sequence.

**M08 — Proposed sequence.** The planner groups face B and A drilling
before outside profiles for each stock piece. The order follows the
optimised layout and can differ from the original sheet preview. Export
the scenario as JSON for review. Monetary amounts use euro cents and
layout coordinates use mm from the top left. The scenario contains no NC
instructions, fixture validation, reservations or machine authorisation.

## Phase II · Batch 4

In **Parametric cabinet**, open **Profile and stock review**. Stock review
also works with square fronts. For the contour tools, choose a fillet or
chamfer first and select the front under **Profile drawing**.

**M04 and M14 — Front preparation.** Move the path slider to inspect the
outside cutter centre at a given percentage of path length. The cutter
diameter is adjustable from 1 to 10 mm. Fillets use concentric arcs and
chamfers use tangent transitions. The orange dot represents the cutter
and the larger ring marks its location. The preview covers one planar
pass only. It excludes depth, tabs, leads, workholding and machine checks.

Export one DXF per selected front. The CORE layer contains a closed polyline
in mm at nominal core dimensions before edging. Arc bulges preserve fillets.
Drilling circles use separate layers for face and depth. Both faces use
the original U/V frame. Face B has no setup mirroring. The drawing has no
cutter compensation and contains no machine commands. Shaped NC export
and transfer to the rectangular designer remain disabled.

**M05 — Stock review.** Compare sheets with and without 90° rotation.
The review reserves one cutter diameter at the border and two between
rectangular blanks. Shaped outlines display in the packed orientation.
Net area and utilisation exclude corner waste and retain drilling area.
If any blanks fail to fit, utilisation is withheld. The independent stock
scenario leaves the existing quote and saved nesting settings unchanged.

**M02 and M03 — Accessories and appearance.** Enable a rail estimate on
a non-drawer bay to see its span and centre in stock review. The centre
is 75 mm below the top of the lower opening and midway through the depth.
The estimate requires 150 mm of clear height. It excludes socket allowances,
drilling, hardware costs and rail solids. The option persists in the plan.
Turn a shaped front in the material preview to inspect its face, thickness
and edge shading. This is an orthographic illustration.

## Phase II · Batch 3

**M02 — Wardrobes.** Open **Parametric cabinet → Wardrobe presets**.
Choose a double wardrobe, a wardrobe with drawers or an open dressing unit.
Apply replaces the dimensions and bays and retains the current material,
stock, hardware settings and rates. Undo restores the previous recipe.
Long clear openings reserve space for hanging garments. Rails are excluded.

**M01 and M14 — Saved profiles.** Set front corners per bay to square,
fillet or 45° chamfer. Radius or setback applies to all four corners of
each door or drawer core in that bay. Dimensions, drill clearance, perimeter
and area before drilling recalculate with the layout. Choose a front under
**Profile drawing** and export an annotated reference SVG in mm. Orange
holes indicate face B. The SVG includes dimension margins.

**M03 — Material preview.** Toggle the front elevation and interior.
Wood panels use illustrative grain in the selected material colour.
The preview does not determine sheet nesting or grain constraints.

**Manufacturing boundary.** Export and load cabinet plans to retain edits.
Rectangular plans use version 1. Shaped plans use version 2 and require
this generator. The generator withholds the rectangular designer model,
CAM and assembly sheets for shaped plans. Nesting and estimates still use
rectangular stock blanks. Save the shaped plan before clearing all corners
to generate a separate rectangular design.

## Phase II · Batch 2

**M02 — Drawer and door settings.** Open **Parametric cabinet**. A stack
of two or more drawers accepts a finished bottom front height. The remaining
fronts divide the rest equally with 4 mm between fronts. Box depth shortens
the drawer from the rear and keeps the front aligned. Zero uses the original
automatic sizing. Both inputs are in mm and saved with the cabinet plan.

Door bays can opt into a hinge pilot pattern. A nonzero inset sets the
centre of each pair from the top and bottom of the unbanded core. Each
pair contains two 5 mm diameter, 10 mm deep holes spaced 32 mm apart on
face B, 28 mm from the outer core edge. Double doors mirror the pattern.
These are editable drilling operations included in CAM. Check the fitting
drawing and shelf positions before use. No hinge cup, plate or slide recess
is generated. Zero disables the pilots.

**M14 — Sections and assembly checks.** Under **Assembly drawings** open
**Bay sections and checks**. Each bay has a side section at one
quarter of its clear width, with Y coordinates measured from the cabinet
base. Assembly checks reference the same panel numbers as the exploded
view. Export all sections as a separate printable HTML document.

**M01 — Corner templates.** Initial drawing-only templates were superseded by the saved front profiles in Batch 3.

## Phase II · Batch 1

In the furniture designer, open **Parametric cabinet**. These additions
extend the generator and leave the Release checklist independent.

| Milestone | Implemented | Further work |
| --- | --- | --- |
| M01 CAD geometry | Circular back-panel drill patterns constrained to each lower compartment | General curve and solid editing |
| M02 Parametric furniture | Per-bay lower opening, automatic shelf and pin adjustment | Further furniture families and fittings |
| M14 Technical drawings | Exploded assembly, numbered panel schedule and dimensioned drill views | General designer drawing views |

For open or door bays with shelves, set **Lower opening** to the clear
height above the bottom board in mm. Zero distributes all clear heights
equally. The remaining openings share the leftover space equally and each
opening needs at least 45 mm. Choose zero, four or eight **Back vents** per
non-drawer bay. The 5 mm through holes are centred in the lower compartment
with a maximum pattern radius of 60 mm. Vent patterns require at least
55 mm of lower clearance. These are editable drilling features. Review
material, tooling and the resulting machining plan before use.

Open **Assembly drawings** to vary the spread or highlight a numbered
panel. **Export printable assembly** generates a standalone A4 landscape
HTML document with a full assembly, dimensions in mm, a panel schedule
and drill views for panels with holes. The diagram is illustrative.
Use written coordinates from the panel's original minimum U/V corner,
including for face B. The plan reflects the current generator preview.
Export the cabinet plan to retain parameters before creating an independent
editable design. Subsequent designer edits do not update this plan.

## Release

This milestone groups the six outstanding acceptance stages. Select **Release
milestone** in the acceptance dashboard to track all six, including completed
stages. The [finish checklist](FINISH_CHECKLIST.md) defines the evidence for each.

| Stage | Required outcome | Depends on |
| --- | --- | --- |
| R08 | Stripe sandbox handoff | — |
| R09 | OpenAI run and reviewed editor receipt | — |
| R15 | Authorized Genmitsu 4040-PRO dry run | R06 |
| R16 | Representative workshop pilot | R04–R08, R14, R15 |
| R17 | Integrated regression on one fixed revision | R02–R16 |
| R18 | Release approval and publication | R01, R17 |

The milestone counts each accepted member once. Overall acceptance still
uses the original 18 stages.

## Historical planning estimates

The former overall estimate of 95% and the milestone estimates below are frozen.
They do not measure release acceptance or remaining effort.

| Milestone | Done | Current capability / improvement | Next step |
| --- | ---: | --- | --- |
| Project foundation | 97% | Shared startup configuration, native-core and storage diagnostics | Broader platform validation |
| Design workspace | 97% | Room/constraint editing and verified source preview with selection, isolation and camera controls | Complete workflow and platform validation |
| Parametric geometry | 93% | Locked points, fixed lengths and parallel/perpendicular wall relationships with bounded solving and schema-9 persistence | Close solver boundary/stress acceptance; topology repairs already exist |
| Building design | 99% | Read-only archived cost verification in UI/CLI with independent priced, missing, zero and blocked compatibility files | Broader building workflow and geometry validation |
| Interiors and furniture | 95% | Shared-design undo/redo across rooms: blocked history recovery, all-placement updates and restart persistence | Shared-design duplication and safe deletion across rooms |
| Drawings and exchange | 93% | Scaled/tiled building sheets and scoped source measurement JSON/CSV | Additional exchange adapters and comparison workflow validation |
| Manufacturing | 96% | Per-panel/face fixture scopes and source-bound printable setup sheets | Controller-specific validation and real-machine dry runs |
| Distributed production | 93% | Portable allocation archives with checksum/replay checks and read-only UI/CLI source comparison | Resource-level scheduling and operational validation |
| Customer and business tools | 89% | Verified empty-store billing recovery with revision checks and exclusive publication | Provider-specific mappings and interoperability validation |
| Assisted design | 95% | Complete local producer/review/application/receipt regression with CLI/UI verification and recorded evidence | Select and integrate a live provider; local browser CI has passed |
| TerraFlux integration | 90% | Verified ZIP/native parser/render checks, source picking, metrics and provenance-bound reports | Native physics capability remains disconnected |
| Release readiness | 100% | Planned local Linux delivery scope verified: checksum/archive recovery, single-origin packaged UI, full production-browser suite and containers | Maintain release regression checks; wider platform coverage remains separate |

Release readiness tracks the planned local Linux archive/container verification scope. Wider product work and additional platforms remain under their respective milestones.

The dated entries below record historical increments; their pending checks and measurements describe those revisions, not the current head. Current native/browser validation is summarized in the latest increments.

This iteration adds a platform archive containing the production frontend, API and native executable. Node.js is required on the target; npm dependencies, Vite and a compiler are not. CI uploads a Linux x64 archive. Other operating systems and Linux distributions remain unverified.

Validation on `feature/toolset` with printable building-sheet snapshots (27 November 2026):

- 471 Node tests passed, with no failures or skips.
- Standalone printable HTML/SVG structure checks passed for A4/A3 portrait/landscape.
- All 5 CMake/CTest checks passed; the native core linked statically.
- Production build and configured bundle budgets passed. The lazy print-preview component and document generator use a 1060 kB total JavaScript allowance; the 195 kB entry and 880 kB initial-load limits are unchanged. Per-chunk and lazy workspace limits are unchanged.
- Release archive creation and extracted-package checks passed: fresh installation, restart, replacement with external data, and offline backup recovery.
- The preceding CI revision passed the production browser suite on Ubuntu 22.04. Tiled output adds a Chromium physical-size and PDF-generation check; verification for this revision is pending. Local browser verification remains unavailable. The system Chromium launcher points to a missing executable, and the Playwright browser download returned HTTP 403 in this environment. No browser workflow pass is claimed for this revision. The suite includes furniture designer, workshop benches and CNC playback checks.

Next verification step: run `npm run test:browser:production` with an installed, working Chromium (install using `npm run test:browser:install`, or set `TERRATEC_CHROMIUM`). Keep development on `feature/toolset`. Then verify preview loading, browser print/Save PDF, HTML downloads and print scale in a browser. This increment adds multi-sheet tiling at the selected scale with 10 mm overlaps, row/column page labels and a 64-page limit. The next increment is startup configuration diagnostics. Browser printing remains unverified; there is no custom PDF renderer. Boundary-line deduplication and linked-opening counts are planning summaries; wall-face areas retain both room-facing surfaces. Shared meshes and material take-offs remain unimplemented. UI browser verification remains pending.

Release follow-up: startup checks and configuration validation. Storage diagnostics now probe writes and validate project files, and unreadable project records return actionable HTTP 422 feedback without being overwritten. Synthetic schema 1–12 fixtures now verify normalization without rewriting source files, explicit-save upgrade preserving IDs and rejected future-version overwrites. Historical release binaries and job/customer cross-version migrations remain unverified.

Startup diagnostics increment (27 November 2026): 471 Node tests and all extracted-package recovery checks passed locally. Corrected a duplicate variable declaration in the new tiled-output browser test; `node --check scripts/browser-smoke.mjs` now passes. Remote browser verification of this revision is pending. Startup validates port/path configuration, runs a bounded native-core sample, checks the production entry and probes storage. Corrupt records warn without preventing recovery. Next: machine-specific manufacturing constraints after CI verification.

Machine-limit increment: 475 Node tests pass, production build and bundle checks pass. Machine settings load in a separate lazy component. Designer budget is 85 kB (actual 83.5 kB); total allowance is 1065 kB (actual 1060.1 kB). Entry and initial limits remain 195/880 kB (actual 193.8/879.9 kB). Browser coverage enables limits, verifies blocked NC export and disables them again. CI verification is pending. The preceding startup/tiled-output revision passed both complete CI runs. Next increment: workshop capacity planning (implemented below).

Workshop capacity increment: 482 Node tests pass, including aggregation, persistence, concurrent/stale saves, corrupt-file protection and API validation. Capacity survives packaged restart, replacement and offline backup recovery. A lazy capacity panel adds a 1070 kB total bundle allowance (actual 1066.5 kB); entry, initial, designer and other limits remain unchanged. Browser coverage saves/reloads limits, previews an assignment and releases capacity after completion. CI verification is pending; the preceding machine-limit revision passed both CI runs. Capacity is advisory and buckets whole sheet counts by due date; it is not a working-calendar or machining-time scheduler. Next increment: billing exchange.

Billing exchange increment: 487 Node tests pass, including saved-snapshot integrity, exact reconciliation, currency handling, profile/edging rounding, repeat exports and CSV formula protection. A lazy panel exports accepted saved quotes; unsaved form changes are excluded. Export keys survive job-backup restoration by using the preserved quote UUID. The generic v1 adapter contract is documented in BILLING_EXCHANGE.md. No invoice, tax or payment record is created. Total JavaScript allowance is 1078 kB (1070 kB before); actual total 1074.8 kB before final build. Initial/entry limits remain unchanged. Browser download verification is pending; the preceding capacity revision passed both CI runs. Next increment: structured assisted-design commands.

Structured-command increment: 493 Node tests pass, including atomic swaps, failure isolation, stale/tampered preview rejection, strict input limits, active-room isolation, locked shells and one-step undo/redo. The command panel is lazy; no language model or external service is connected. Production build passes with entry 194.5 kB and initial 880.6 kB. Initial allowance is 882 kB (880 kB before); entry remains 195 kB. Total allowance is 1085 kB (1078 kB before), actual 1081.8 kB. Browser coverage previews without mutation, rejects stale application and checks exported model state across undo/redo. Remote CI verification is pending; the preceding billing revision passed both full CI runs. Next increment: TerraFlux model exchange contract.

TerraFlux contract increment: PR #3 was confirmed merged into main at 1a5093b; development stays on feature/toolset. This increment adds TerraTec-side geometry exchange only. 499 Node tests pass, covering transformed world coordinates, polygon winding, opening cutouts, scoped links, placed-design metre conversion and tamper rejection. Build, bundle and package recovery checks pass. Lazy export/verifier UI adds a 1090 kB total allowance (1085 kB before); actual 1087.6 kB, entry 194.8 kB, initial 880.9 kB. Entry/initial ceilings remain 195/882 kB. Browser export/read-only verification tests are pending CI. No TerraFlux receiver or simulation is connected. Next increment: receiver adapter fixtures and compatibility checks.

Reference receiver increment: 504 Node tests pass. Frozen v1 fixtures check triangle counts, transformed bounds and normals independently of current export generation. Reference conversion verifies source integrity, triangulates surface apertures and furniture bounds, preserves scoped links and supports explicit rigid placement; overlapping rooms require opt-in. Browser/CLI checks remain local and do not connect a physics engine. Production build and packaged recovery pass. Total bundle allowance is 1095 kB (1090 kB before), actual 1092.4 kB; entry 194.8 kB and initial 881.0 kB remain within unchanged ceilings. Production browser CI is pending. Next increment: receiver scene preview and placement controls.

Receiver-preview increment: 508 Node tests pass, including mesh topology/normals, camera framing, large-offset precision and geometry/material disposal. The lazy isolated 3D preview supports explicit X/Y/Z/yaw, fit, ceilings and wireframe; invalid placement retains the last valid scene. Preview settings do not change the project or file. Production build and packaged recovery checks pass. Total bundle allowance is 1105 kB (1095 kB before), actual 1098.4 kB; entry/initial remain 194.8/881.0 kB within unchanged ceilings. Browser rendering, placement, rejection and workspace-isolation checks are pending CI. Live simulation remains disconnected. Next increment: material mapping and simulation handoff validation.

Material-handoff increment: 513 Node tests pass, including explicit physical-value validation, reference binding, missing mappings, geometry acknowledgements, scoped overrides and mixed-material designs. Export revalidates source geometry and mappings, includes the original model, and infers no mass. Production build and packaged recovery pass. The lazy panel raises the total budget to 1115 kB (1105 kB before); measured 1107.1 kB before final source-model inclusion. Entry/initial remain within unchanged limits. Browser blocked/valid handoff download checks are pending CI. Live simulation is disconnected; solver-specific material acceptance remains pending. Next increment: read-only round-trip handoff verification.

Handoff-verification increment: 519 Node tests pass, including frozen legacy compatibility, whole-payload checksums, derived-data reconstruction, strict checksum policy, tamper rejection, placement/overlap and read-only CLI checks. UI verification never imports model or mapping data and distinguishes archived-model hashes. New v1 exports gain an optional-compatible checksum field; old v1 files remain derived-only unless strict policy is selected. Build and package recovery checks pass. Total 1110.7 kB is within the unchanged 1115 kB allowance; entry/initial limits remain unchanged. Browser new/legacy/strict/tampered file checks are pending CI. Engine acceptance and live simulation remain disconnected. Next increment: receiving-engine capability checks and adapter wiring.

Native-adapter increment: inspected the receiving code and selected TerraFlux Engine's native scene-v2/OBJ loader at pinned commit 1ce82c3; weather/grid Physics scenarios are a separate interface. The exported fixture was accepted by the actual pinned C++ scene and OBJ parsers: 28 triangles, bounds and normals matched. Other repository worktrees were read-only; the harness builds archived committed sources in a temporary directory. 522 Node tests pass. Browser bundle ZIP/CRC checks are pending CI. Build and package recovery pass. Total budget is 1125 kB (1115 kB before), actual 1117.4 kB; initial/entry limits unchanged. Physical materials remain sidecar data and live simulation is disconnected. Full viewer rendering is not yet verified. Next increment: native rendering smoke checks and solver capability negotiation.

Native-render increment: pinned engine built and actually rendered the exported 28-triangle fixture through GLFW Null/OSMesa on llvmpipe OpenGL 4.5 core. Direct/offscreen modes each produced 3,838 visible OBJ pixels; the 1280×800 offscreen target had no fallback or resize failures. A repeatable checker, strict evidence parser and measured reference report are included. Xvfb was blocked by Unix socket restrictions; desktop/hardware graphics is not claimed. The test-only context bootstrapper selects the supported headless backend, retaining core 4.3+ while disabling OSMesa's unsupported forward-compat bit; renderer/pixel functions are not replaced. Capability requirements block unsupported physical simulation and treat rendering as per-device runtime validation. 526 Node tests, build, bundle and package recovery pass locally; browser gating checks are pending CI. Total 1119.4 kB remains within the unchanged 1125 kB allowance. Live physics stays disconnected. Next increment: native resource-budget and source-element traceability checks.

- Native adapter: configurable logical CPU mesh/triangle admission, pinned C++ budget agreement, and triangle-to-source/material lookup implemented. Parser peak/GPU budgeting and native picking remain open.

Native-bundle verification increment: read-only ZIP verification rebuilds all four files from the checksummed source handoff, rejects archive/content inconsistencies, and applies independent receiving resource limits. Available in the adapter panel and `check:native-bundle` command; source lookup works on accepted bundles. Canonical TerraTec exports only; no signature/authorship, renderer or live-physics claim. The lazy adapter increases the total JS allowance from 1125 to 1130 kB; entry, initial and per-workspace limits remain unchanged.

Supplied-native-bundle increment: parser/render commands accept `--bundle` and share bounded, verified input loading before engine access. Fixture mode follows the same path. Reports bind native evidence to the exact archive SHA-256, byte count and receiving resource admission. New tests cover distinct supplied geometry, archive identity, strict CLI options and rejection before engine access. Browser output and bundle budgets are unchanged. Live simulation remains disconnected.

Measured supplied-bundle check: a distinct 5×3×3.2 m room ZIP (SHA-256 `21c3dbedf5b645ac6f1fb6deb59ae436b93de5050ff1c8727bce10700d76b551`) passed native parsing with 12 triangles and 3,600 logical CPU mesh bytes. The same archive rendered 4,312 visible OBJ pixels in both direct and offscreen OSMesa/llvmpipe OpenGL 4.5 modes, with no offscreen fallback or resize failure. Reference parser/render reports are committed under `fixtures/terraflux/native-supplied-*-reference.json`; source geometry is reproducible from the supplied-input test. All 539 Node tests, build, unchanged bundle limits and packaged recovery pass locally. Browser CI is pending for this increment.

Native-report viewing increment: the lazy adapter displays the exact ZIP SHA-256 and imports parser/render reports with strict archive/source/profile/resource and evidence matching. Invalid reports and changed bundle/settings clear stale evidence. Reports are labeled imported records, without promoting native capability status or claiming a new run/authenticity. Total JS allowance increases from 1130 to 1135 kB for report matching; entry/initial and workspace allowances are unchanged. Browser tests cover parser/render display, mismatch rejection and clearing after settings changes.

Native-source selection increment: exported/verified bundles retain their verified receiver scene for a lazy read-only browser preview. Click/raycast and accessible source selection map local mesh faces to native global triangle ranges, highlight a complete source element and synchronize source/material lookup. Ceiling cutaway, wireframe, fit, Escape/focus restoration and resource cleanup are included. The native engine still receives one mesh node; browser selection does not add native picking or live physics. All 548 Node tests, build and package recovery pass. Total JS is 1140.3 kB within the new 1145 kB allowance (1135 kB before); startup/entry allowances are unchanged. Browser selection checks are pending CI.

Native-preview inspection increment: element isolation excludes hidden meshes from picking and follows source selection. Selection framing uses the selected mesh bounds and orbit centre, supporting flat walls/ceilings, furniture, translations and viewport changes; whole-scene fit remains available. All 551 Node tests, build and package recovery pass. Total JS is 1141.9 kB within the unchanged 1145 kB allowance; entry/initial limits are unchanged. Browser isolation, selection framing and restoration checks are pending CI. Live native picking and physics remain disconnected.

Native-source measurement increment: selected-element inspection now exposes source-coordinate bounds/spans, centre, triangulated area and native triangle range. Opening voids are respected and rotated furniture bounds are explicitly approximate, without volume/mass inference. All 555 Node tests, build and package recovery pass. Total JS is 1145.4 kB within the new 1150 kB allowance (1145 kB before); entry/initial limits are unchanged. Browser wall/floor measurement update checks are pending CI.

Native-measurement export increment: selected/all-element JSON and CSV reports retain archive/source identity, engine commit, explicit units, scoped references, full-precision measurements and approximation limitations. All scope includes hidden ceilings and isolated-out elements, without inferred totals. CSV protects spreadsheet text while preserving numeric negative coordinates. All 559 Node tests pass; build and package checks run with the unchanged 1150 kB total allowance. Browser JSON/CSV download and isolated all-scope checks are pending CI.

Measurement-report verification increment: bounded JSON and canonical CSV reports are rebuilt against the selected verified ZIP, comparing measurements, provenance, units, scope, references, approximation labels and limitations. Rejected reports clear prior evidence; verification does not edit geometry or selection. All 564 Node tests, build and package recovery pass locally. Total JS is 1152.7 kB within the new 1155 kB allowance (1150 kB before); entry/initial budgets are unchanged. Browser round-trip, altered-area rejection and close/reopen clearing checks are pending CI.

Verified measurement comparison increment: a lazy comparison panel verifies a candidate ZIP, matches scoped source IDs, reports added/removed and signed changed/unchanged measurements, and exports provenance-bound JSON. No spatial pairing, alignment, physical-property comparison or inferred totals are claimed. Five new tests cover identical input, dimension changes, renamed IDs, corrupt ZIPs and changed physical values with unchanged measurements. Build and package recovery pass. Total JS is 1160.1 kB within the new 1165 kB allowance (1155 kB before); entry/initial limits are unchanged. Browser same/changed/corrupt comparison and JSON export checks are pending CI.

Comparison navigation increment: status filters and case-insensitive scoped-ID search show visible/total rows and an empty state without changing full JSON exports. Baseline-present rows select/frame their source element in 3D; candidate-only rows are explicitly disabled. Current selection and isolation synchronize through the existing native range lookup. All 569 Node tests, build and package recovery pass locally within the unchanged 1165 kB total allowance. Browser filtered export, search/selection, camera framing and candidate-only action checks are pending CI.

Candidate-preview increment: candidate-present comparison rows open a separately identified, read-only 3D preview using the already verified candidate geometry and source ranges. Added elements are inspectable; candidate selection/exports stay tied to its ZIP while the baseline selection remains unchanged. Closing/Escape and focus restoration reuse preview cleanup; recursive comparison controls are suppressed. Candidate context is kept out of comparison JSON. All 570 Node tests, build and package recovery pass locally. Total JS is 1164.9 kB within the unchanged 1165 kB allowance; startup budgets are unchanged. Browser candidate identity, selected export, independent selection and close/reopen/Escape checks are pending CI.

Constraint-conflict diagnostics increment: solver failures carry bounded-iteration details, attempted per-rule residuals, point locks/edited corners and affected wall IDs. The Room constraints panel exposes inspect/dismiss actions and distinguishes attempted residuals from saved geometry; Plan draws affected saved wall spans. Diagnostics are conservative involvement information, not a minimal unsatisfiable-set proof. Successful edits, room changes and dismissal clear transient state; failed edits remain atomic. Tests cover blocked lengths, locked points, angular failures, nonconvergence, successful residual tolerances and projected failure spans. All 575 Node tests, build and package recovery pass locally. Entry is 195.3 kB, initial JS 882.3 kB and total 1168.5 kB within adjusted 196/885/1175 kB limits (195/882/1165 before); other workspace limits are unchanged. Browser failed-attempt, unchanged export, inspect/dismiss/highlight and successful-edit clearing checks are pending CI.

Constraint-repair preview increment: failed fixed-length and parallel/perpendicular edits retain their original request. Users explicitly choose saved rules to relax, retry into an isolated candidate room, and see changed corners plus a saved/proposed schematic before Apply. Preview validates the full project, including openings/furniture and linked room data; apply rechecks the source snapshot and recomputes the candidate, with one normal undoable room commit. Discard, rule-choice changes, project changes and different failure identities clear stale candidates. No repair rules are guessed automatically. Endpoint/construction failure repair is not yet offered. Five new tests cover non-mutating retries, stale/tampered plans, undo, blocked door clipping, locked/invalid inputs and angular repair. All 580 Node tests pass. Build and package recovery pass within unchanged 196/885/1175 kB allowances. Browser preview/discard/invalidation/apply/undo and failure-switch checks are pending CI.

Endpoint-repair increment: endpoint edits capture validated wall/corner identities and coordinates after the original snap settings are resolved. Constraint failures carry that immutable request into the repair panel. Retry pins both captured endpoints without resnapping against later grid/draft settings, then uses full project validation and the existing stale-plan/apply/undo guards. Other retained point and length rules still block incompatible repairs. Five new tests cover draft/snap independence, exact pinned endpoints, undo, malformed corner pairs, unrelated relaxation, opening clipping and explicit fixed-length relaxation. All 585 Node tests, build and package recovery pass locally. Entry is 196.3 kB within a new 197 kB allowance (196 before); initial 883.3 kB and total 1174.2 kB remain within unchanged 885/1175 kB limits. Browser captured-coordinate persistence, preview/discard, explicit apply and undo checks are pending CI. Wall-construction failure repair remains diagnostic-only.

Wall-move repair increment: construction error wrapping preserves structured constraint diagnostics, and failed Move wall actions retain their original wall ID and signed distance. Explicitly relaxed rules are removed only in the candidate; the original wall move is retried with its existing line/opening rehosting behavior and full project validation. Later wall selection/distance draft changes do not alter the pending request. Retained point locks and invalid opening rehosting still block repair. Four new tests cover preserved diagnostics, non-mutating captured retries/undo, retained rules and invalid requests, plus inward/outward geometry and blocked opening placement. All 589 Node tests, build and package recovery pass locally. Entry/initial/total JS are 196.5/883.5/1174.8 kB within unchanged 197/885/1175 kB limits. Browser blocked preview, captured-request ownership, discard, apply and undo checks are pending CI. Replacement/removal repair remains diagnostic-only.

Wall-repair CI follow-up: the new editing sequence exposed an existing timeline omission—single-room shell history did not include saved constraints. Constraint-only changes could be skipped while the timeline cursor advanced, leaving stale locks in reconstructed history after later geometry edits. Room-shell history now includes constraints, so additions/removals and room-shell restoration carry rules together with geometry. Two regression tests fail before the fix and pass after it, covering constraint-only history roundtrip/server validation and atomic shell restoration with/without rules. All 591 Node tests, build and package recovery pass locally within existing bundle limits. Full browser project-save verification is rerunning in CI.

### Single-wall replacement repair previews

Failed single-wall replacements can capture their snapped line and preview an explicit selection of saved rules to relax. Apply recomputes and validates the full project, preserves wall identity and records one undoable edit. Multi-wall replacements remain diagnostic-only because their topology changes require separate corner mapping.

Validation: 597 Node tests pass, including six replacement repair cases for captured coordinates, stale/tampered previews, retained constraints, opening validation, slanted lines and infinite-line semantics. Production build and bundle checks pass (196.6 kB entry; 883.6 kB initial; 1175.9 kB total against an 1180 kB allowance). Browser coverage exercises captured grid coordinates, blocked/valid previews, discard, apply and undo.

### Topology-aware multi-wall replacement repair

Captured 2–8-line replacements now support explicit constraint repair previews. Changes are matched by stable corner identity, with separate new/retired corners rather than index-based movement. Retired wall/corner rules must be selected for relaxation; unrelated constraints, openings, furniture and full-project validation remain enforced. Apply recomputes the captured request and records one undoable edit. Removal remains diagnostic-only.

Validation: 601 Node tests pass, including split identity mapping, retained locks, retired references, malformed/stale/tampered previews, opening rehosting and undo. Build and bundle checks pass: entry 197.1 kB (198 kB allowance), initial 884.1 kB (885 kB), total 1177.3 kB (1180 kB). Production browser coverage includes blocked preview, captured request ownership after draft/selection changes, new/retired corner display, discard, apply and undo.

### Wall removal constraint repair previews

Failed removals capture the original wall identity and retry only after explicitly selected saved rules are relaxed. Preview lists retired/new corners and the IDs/types of openings removed with the wall. Retained rules, valid neighbour intersections, minimum wall count and full-project validation remain enforced. Apply recomputes the candidate; one undo restores geometry, constraints and openings.

Validation: 604 Node tests pass, including removal metadata, retained-neighbour constraints, stale/tampered requests, parallel neighbours, minimum wall count and undo. Build, bundle and all packaged installation/recovery checks pass; measured entry 197.2 kB, initial 884.1 kB, total 1178.0 kB within existing budgets. Browser coverage exercises captured removal ownership after selection changes, blocked/valid previews, new/retired corners, discard, apply and undo.

### Opening position impacts in constraint repair previews

Repair previews now compare retained openings by ID and show saved/proposed host walls, offsets from wall end A and both world endpoints. Detection includes translation, offset-only changes when neighbouring walls extend, rotation about a fixed centre and split-wall rehosting. Unchanged openings are omitted; removed openings retain their separate impact list. Preview remains non-destructive and Apply recomputes the full candidate.

Validation: 609 Node tests pass, including five opening-impact cases. Production build and bundle checks pass within existing allowances (entry 197.2 kB, initial 884.1 kB, total 1179.3 kB). Browser coverage now carries a door through wall-move and split repair previews and verifies its removal impact before wall removal.

### Opening impact markers in repair drawings

The shared preview transform now projects affected opening spans alongside saved/proposed outlines. Saved openings use blue dashes, proposed openings use solid mint and removed openings use red spans with midpoint crosses. Each marker has an accessible state/type/ID label and title; the legend explains patterns and overlap, with exact positions retained in the impact details. No project or history mutation occurs during drawing.

Validation: 612 Node tests pass, including shared-frame projection, removed-span midpoint and unchanged/negative-coordinate cases. Build, bundle and packaged installation/recovery checks pass. Total JavaScript is 1180.5 kB with a measured allowance increase from 1180 to 1182 kB; entry 197.2 kB and initial 884.1 kB retain existing limits. Browser coverage checks saved/proposed marker coordinates and stroke patterns, plus removed-opening crosses.

### Assisted wall-move commands

The bounded v1 command interface accepts move-wall with a wall ID and signed metre distance. Wall moves reuse construction validation, saved constraints and wall locks; mixed wall/furniture batches preview wall endpoints, dimensions and opening impacts, then apply as one undo step. Each wall move must fit the current intermediate room; full-project validation protects linked openings and inactive rooms. No rules are automatically relaxed.

Validation: 618 Node tests cover mixed batches, undo/redo, constraints/locks, invalid/no-op/stale requests, opening relocation, inactive rooms and linked-opening protection. Build and packaged checks pass; total JavaScript 1182.5 kB within an allowance increased from 1182 to 1185 kB; entry/initial limits unchanged. Browser coverage exercises non-destructive wall preview, apply, undo/redo and rejection of a later invalid command.

### Assisted wall replacement commands

The strict v1 command interface accepts replace-wall with 1–8 A/B lines and deterministic generated wall IDs. Preview compares wall endpoints by identity, separately lists new/retired walls and corners, and shows opening rehosting impacts. Single-line replacements keep wall identity; later commands may target generated IDs. Constraints, locks, geometry, openings, furniture and final project connections remain enforced. Mixed batches retain one undo/redo step.

Validation: 622 Node tests pass, including split rehosting, identity retention, chained generated-ID commands, constraints/locks, malformed lines, stale requests and undo/redo. Build, bundle and packaged recovery checks pass within existing allowances (entry 197.2 kB, initial 884.2 kB, total 1183.6 kB). Browser coverage checks new/retired wall preview labels, non-destructive preparation, apply and undo/redo.

### Assisted wall removal commands

The strict v1 command interface accepts `remove-wall` with a wall ID. Removal
uses the existing constructor, extends neighbouring wall lines and drops hosted
openings. Preview lists removed openings alongside retired/new topology and
retained opening position changes. Mixed furniture/wall batches apply as one
undo/redo step. Constraints, locks, minimum wall count, geometry, furniture and
linked-opening validation remain enforced without automatic rule relaxation.

Validation: 626 Node tests pass, including mixed-batch undo/redo, removed-opening
impacts, generated IDs, stale/tampered previews, inactive rooms, connected openings
and invalid geometry. Production build and bundle checks pass within unchanged
allowances (entry 197.2 kB, initial 884.2 kB, total 1184.1 kB). Packaged
installation/recovery checks pass. Browser coverage adds split/removal preview,
apply, undo/redo and whole-batch failure isolation; local execution is blocked by
the missing Chromium binary behind the system launcher, so remote CI verification
is pending. CMake is unavailable locally; the core was built directly with g++.
Next: bounded opening-edit commands with explicit host and fit validation.

### Assisted opening commands

The v1 interface accepts `add-opening`, `update-opening` and `remove-opening`.
Add/update require complete door/window records with explicit host walls; update
retains an existing ID. Current opening limits, fit, separation, header/end
clearances, door/window rules and wall locks are enforced at every opening edit.
Final full-project validation protects linked openings and inactive rooms.
Previews display complete before/after records, including height, sill, hinge and
swing changes that do not move the opening. Mixed batches keep one undo/redo step.

Validation: 632 Node tests pass, including mixed edits, full impact records,
malformed/overlapping/out-of-bounds records, locks, generated-wall references,
linked openings, inactive rooms and stale/tampered requests. Production build
and packaged installation/recovery checks pass. Measured JavaScript: entry
197.3 kB, initial 884.2 kB, total 1186.2 kB. The lazy command panel increases the
total allowance from 1185 to 1190 kB; entry/initial/workspace limits are unchanged.
Production browser coverage adds opening add/update/remove previews, unchanged
preparation, apply/undo/redo and invalid-host rejection. Local browser execution
remains unavailable; remote CI verification is pending. Assisted-design estimate
is now 30%; equal-weight overall estimate remains approximately 83%.
Next: explicit point-lock and fixed-length commands with bounded solver validation.

### Assisted point-lock and fixed-length commands

The v1 interface accepts explicit `lock-point`/`unlock-point` and
`set-length`/`remove-length` operations. Point locks capture current coordinates;
repeated lock requests reject instead of toggling. Length changes reuse the
256-iteration solver and 1e-6 residual acceptance. Each constraint command checks
the full project before processing the next command, retaining opening/furniture
fit and linked-opening validation. Rules are relaxed only by explicit removals.
Preview includes saved/proposed rules, residuals and changed wall endpoints;
constraint-only edits keep normal one-step undo/redo.

Validation: 637 Node tests pass, covering mixed geometry/rule undo, captured locks,
explicit removals, retained angular rules, invalid/conflicting requests, room locks,
opening/furniture fit, linked openings, inactive rooms and stale/tampered previews.
Production build, bundle and packaged recovery checks pass. Entry/initial/total
JavaScript are 197.3/884.2/1188.4 kB within unchanged allowances. Production browser
coverage adds constraint previews, apply/undo/redo, explicit removal and conflict
rejection; remote CI is pending for this revision. The preceding opening-command
revision has a successful CI run. Local Chromium remains unavailable.
Assisted design is estimated at 35%; equal-weight overall is approximately 84%.
Next: explicit parallel/perpendicular wall relationship commands and removals.

### Assisted wall relationship commands

`set-relationship` accepts two wall IDs and `parallel`/`perpendicular`;
`remove-relationship` explicitly removes that unordered pair's saved rule.
The bounded solver and full-project validation run before accepting a changed
relationship. Other rules, wall locks, opening links and inactive rooms remain
protected. Repeated identical rules preserve ordering and produce no edit; a
failed replacement leaves the original rule intact. Existing rule/residual and
wall impact previews support both rule-only and geometry-changing batches.

Validation: 642 Node tests pass, including unordered pairs, duplicate/no-op
handling, explicit removals, retained rules, malformed IDs/types, locked-point
conflicts, generated wall IDs, linked openings, inactive rooms and stale/tampered
previews. Production build, unchanged bundle limits and packaged recovery pass.
Browser coverage adds parallel/perpendicular preview, apply/undo/redo, reversed
pair removal and invalid self-pair rejection; CI is pending for this revision.
The preceding point/length revision's CI was still running during this increment.
Local Chromium remains unavailable. Assisted design is estimated at 40%;
equal-weight overall remains approximately 84%.
Next: guided command examples and clearer batch error diagnostics.

### Guided command examples and indexed diagnostics

The command panel now offers six example categories using current room, wall and
corner identities. Examples skip existing point locks/fixed lengths, select the
closest available angle-rule pair and remain editable drafts requiring preview.
Loading never changes project state. Examples may still fail fit/constraint checks.

Failures now distinguish request rejection, an indexed command failure, final
batch validation and blocked apply. Indexed errors show operation and target,
with bounded labels; solver failures retain attempted rule residuals, iterations
and tolerance. Final validation does not incorrectly attribute a failure to the
last command. Draft/project changes clear stale diagnostic details.

Validation: 647 Node tests pass, including all six examples, active/generated
identities, exhausted locks, invalid/duplicate example IDs, exact indexed errors,
solver diagnostic preservation, request/batch attribution and unchanged source.
Production build and packaged recovery pass. Entry/initial/total JavaScript are
197.3/884.2/1194.4 kB; the lazy guidance increases total allowance from 1190 to
1195 kB without changing startup or workspace limits. Browser coverage adds
example loading without mutation, indexed target errors, malformed requests and
final batch errors; verification is pending CI. Preceding point/length CI passed;
relationship-command CI was still running during this increment.
Assisted design is estimated at 45%; equal-weight overall is approximately 85%.
Next: portable, source-bound proposal import/export for review before application.

### Source-bound design proposal exchange

Valid previews export bounded v1 proposal files containing commands, normalized
whole-project/active-room source identity, expected result hash and a payload
checksum. Imports verify those fields and recompute the result before loading
commands into the draft only. Import invalidates prior previews, including on
failure; applying requires a fresh preview and explicit action. Async source/draft
changes reject stale work. Files are local, contain no project backup and provide
consistency checks rather than authenticated authorship.

Validation: 652 Node tests pass, including deterministic/read-only roundtrip,
source and active/inactive room changes, tampered payloads, independently
recomputed checksum with result/source mismatches, strict format/size checks and
async input snapshots. Production build and packaged recovery pass. Total JS is
approximately 1199.2 kB with allowance increased from 1195 to 1200 kB; startup
and workspace limits are unchanged. Production browser coverage adds export,
import into draft only, fresh preview/apply/undo, tamper rejection and mismatched
source rejection. Local Chromium remains unavailable; remote CI is pending.

The preceding guidance revision failed its browser check because the example
select's wrapping label included option text in the accessible name. An explicit
Command example aria-label fixes exact-label selection without changing option
behavior. Both preceding relationship-command CI runs passed.
Assisted design is estimated at 50%; equal-weight overall remains about 85%.
Next: proposal adapter contracts and richer review workflow.

### Proposal adapter contract and read-only review

A strict v1 adapter envelope wraps existing proposal files with bounded title,
producer label and one reason per command. Outer checksum and inner proposal
source/result verification both run before review. Plain proposal v1 remains
supported without inferred rationale. Metadata is escaped text and explicitly
unverified; no external provider or service is connected.

Imports now open a read-only ordered command review before replacing the draft.
Command details show operation, target, complete fields and any supplied reason.
Users can discard or explicitly load reviewed commands; source/draft checks guard
loading, and changes clear stale review. Fresh preview and explicit apply remain
required. PROPOSAL_ADAPTER.md documents the producer/verifier API, strict fields,
canonical hashes, 192 KiB adapter limit and retained inner proposal/command limits.

Validation: 658 Node tests pass, including plain-file compatibility, ordered
metadata binding, bounded/strict fields, nested tamper checks, source mismatch and
asynchronous snapshots. Production build, bundle and package recovery pass.
Entry/initial/total JS are 197.3/884.2/1202.5 kB; total allowance rises from 1200
to 1205 kB while startup/workspace limits remain unchanged. Browser coverage adds
review-before-loading, adapter details, discard and draft-change invalidation.
Remote CI is pending; preceding proposal-exchange CI was still running during
this increment. Local Chromium remains unavailable.
Assisted design is estimated at 55%; equal-weight overall is approximately 86%.
Next: export review receipts linking reviewed commands to applied results.

### Confirmed application receipts

After applying a batch, the command panel waits for the editor's actual project
to match the expected full-project result before producing a receipt. The receipt
recomputes the request, checks the committed result hash and links the source,
ordered commands, proposal hash, optional reviewed adapter hash and local time.
Draft changes clear imported-origin claims. Failed or unrelated results do not
produce a new receipt. The latest successful record remains explicitly historical
after undo/later edits and is session-local until downloaded. No signed authorship
or durable audit-log claim is made.

Validation: 663 Node tests pass, covering independently calculated hashes, reviewed
plain/adapter identity, wrong/undone results, changed/tampered reviewed requests and
async historical snapshots. Build, bundle and packaged recovery checks pass.
Entry/initial/total JS are 197.3/884.2/1205.2 kB; total allowance increases from
1205 to 1210 kB while startup/workspace limits remain unchanged. Browser coverage
checks receipt export after reviewed application and stable historical identity
after undo. Remote CI is pending; both prior proposal-exchange CI runs passed.
Adapter-review CI was still running during this increment. Local Chromium is
unavailable. Assisted design is estimated at 60%; overall remains about 86%.
Next: read-only verification of archived receipts against source/result data.

### Read-only archived receipt verification

The verifier accepts source/result project JSON, an archived application receipt
and an optional reviewed proposal/adapter archive. It checks strict receipt
fields, checksum and origin, recomputes source/commands/result and optionally
checks the exact independently verified archive identity. Reviewed receipts
without supplied archives report not-supplied rather than verified evidence.
Workspace, command draft, history and latest receipt remain untouched. Changed
files clear prior evidence; asynchronous file selections/verification reject stale
results while allowing independent input files to finish loading.

Validation: 668 Node tests pass, covering read-only roundtrip, archive evidence
levels/identity, tampering and rehashed false claims, mismatched source/result,
strict format/size/origin/date checks and asynchronous snapshots. Build, bundle
and packaged recovery checks pass. Entry/initial/total JS are 197.3/884.2/1210.5
kB; total allowance increases from 1210 to 1215 kB while startup/workspace limits
remain unchanged. Browser coverage adds source/result/receipt verification, optional
archive checking, tamper rejection, stale-report clearing and workspace isolation.
Remote CI is pending; both adapter-review CI runs passed. The preceding receipt
export revision was still running during this increment. Local Chromium remains
unavailable. Assisted design is estimated at 65%; overall rounds to about 87%.
Next: source-checkout CLI for repeatable read-only receipt verification.

### Source-checkout receipt verification CLI

`npm run check:receipt -- source.json result.json receipt.json` exposes the shared
read-only verifier as a source-checkout command. `--archive FILE` verifies optional
reviewed evidence; `--require-archive` rejects reports without a matching archive.
Direct Node execution writes one JSON report to stdout on success, JSON errors to
stderr on failure, with exit codes 0/1/2 for consistency/verification/usage. Help
and strict flag parsing are documented. Inputs use bounded regular-file reads,
size-change detection and guaranteed handle cleanup; no files/storage are written.

Validation: 672 Node tests pass, including real child-process CLI success, archive
evidence policy, exact exit/output channels, tampering, wrong/missing/malformed/
oversized/nonregular inputs, strict flags and byte-identical source files. Npm
script wiring/help, production build and unchanged bundle limits pass. No frontend
behavior changed, and no new browser test is required for this CLI-only increment.
Both receipt-export CI runs passed; preceding archived-verifier CI was still
running during this increment. Remote checks for this revision are pending.
Assisted design is estimated at 70%; equal-weight overall remains about 87%.
Next: frozen interoperability fixtures for proposal and receipt adapters.

### Frozen design exchange interoperability fixtures

Committed synthetic v1 vectors now freeze hand-specified source/result projects,
requests, plain proposals, adapter envelopes and all three receipt origins for
wall-only and mixed geometry/opening/constraint cases. Python standard-library
JSON/SHA-256 built the expected payloads independently of TerraTec exporters.
A separately pinned manifest hashes archived bytes and records exact evidence
reports. Frozen negative vectors distinguish corrupt payloads from a correctly
checksummed but invalid derived result.

Validation: 678 Node tests pass. Six new compatibility tests check fixture/pinned
manifest bytes, hand-specified normalized geometry, command execution, byte-exact
export reproduction, accepted/rejected archived files and every CLI receipt origin
without changing files. The documented npm CLI example passes with required
reviewed archive evidence. No runtime/frontend behavior or bundle limits changed.
Both archived-verifier CI runs passed; preceding CLI CI was still running during
this increment. Checks for this revision are pending. Fixture docs describe
intentional versioned evolution and explicitly limit compatibility claims to the
listed cases. Assisted design is estimated at 75%; overall remains about 87%.
Next: versioned adapter capability discovery for supported operations and limits.

### Versioned adapter capability discovery

`npm run design:capabilities` and the shared `designCapabilities()` API report
versioned command syntax, all 17 operations, top-level/nested fields, enums,
format versions, limits and explicit workflow requirements without project input
or an external provider. The command validator now uses the same frozen field
registry as discovery; existing exporters and frozen fixture behavior are retained.
Each report is a fresh serializable object and cannot mutate future validation.

Validation: 682 Node tests pass, including implemented-limit agreement, advertised
operation recognition/strict fields, report mutation isolation and structured CLI
outputs/usage errors. Production build, unchanged bundle budgets and packaged
recovery checks pass. Measured entry/initial/total JS are 197.3/884.2/1210.6 kB.
Both preceding receipt-CLI CI runs passed; fixture CI was still running during
this increment. Remote checks for this revision are pending.
Assisted design rises from 75% to 80%; overall rounds to approximately 88%.
Progress tables use an upward arrow on milestones improved in the latest increment
and include the previous percentage; unchanged milestones receive no upward arrow.
Next: adapter preflight against capability reports before proposal generation.

### Adapter capability preflight

`preflightDesignCommands` checks producer/receiver operation support, command and
capability versions, units, strict top-level fields and narrower byte/count/segment
limits without project input. Reports contain indexed issues and always mark
geometry as unvalidated. Adapter generation runs preflight before unchanged full
source/geometry validation and hashing; optional receiver reports cannot relax
local requirements. The read-only `design:preflight` CLI supports bounded command
and capability files with structured output and separate usage/failure exits.

Validation: 687 Node tests pass, including narrower receivers, unsupported versions
and operations, malformed reports/requests, missing/extra fields, mutation isolation,
required adapter admission, subsequent geometry rejection and CLI file/output
behavior. All frozen exporter/receipt compatibility checks still pass. Production
build and unchanged bundle limits pass (197.3/884.2/1210.6 kB entry/initial/total).
Both frozen-fixture CI runs passed; capability-discovery CI was still running
during this increment. Remote checks for this revision are pending. No external
provider is connected and syntax admission does not replace preview.
Assisted design rises from 80% to 85%; overall remains about 88%.
Next: source-checkout adapter producer CLI using preflight and local snapshots.

### Local adapter producer CLI

`design:produce` reads bounded project, command and review metadata files, accepts
optional receiver capabilities, then performs preflight and full result validation
before emitting an existing v1 adapter envelope. It does not apply the proposal or
contact a provider. Stdout mode returns clean adapter JSON under direct Node
execution. Explicit output publishes a complete file through same-directory
temporary storage and exclusive linking; existing files/input paths/symlinks are
never overwritten. Output failures clean temporary storage.

Validation: 692 Node tests pass. Five new child-process tests reproduce independent
frozen adapters byte-for-byte, verify reviewable output/source immutability,
exclusive publication and cleanup, narrower receiver rejection, geometry/metadata/
file failures and strict usage/output behavior. Npm help wiring passes. No
frontend/runtime bundle behavior or limits changed. Both capability-discovery CI
runs passed; preflight CI was still running during this increment. Checks for
this revision are pending. Assisted design rises from 85% to 90%; overall rounds
to approximately 89%.
Next: end-to-end producer-to-browser review/application/receipt regression coverage.

### Complete local assisted-design workflow regression

The browser suite now uses the actual capabilities and producer CLIs to create a
file from its exported source snapshot, then checks ordered review, explicit draft
loading, preview and application without premature mutation. The browser-exported
receipt must match the adapter/proposal/result identities and pass required-archive
CLI verification. Undo restores the source, and the read-only browser verifier
checks the historical source/result/receipt/archive files without workspace edits.
A successful path records test-results/design-producer-workflow.json for existing
CI artifacts. Node tests cover the same complete boundaries and edited-draft
origin rejection.

Validation: 694 Node tests pass; browser script syntax passes. Local browser launch
is blocked by the missing Chromium binary behind the system launcher, so the
complete browser path awaits remote CI. One preceding preflight CI run passed;
the other and the producer revision were still running during this increment.
No production behavior, bundle budgets or wire formats changed. Assisted design
rises from 90% to 95% as a planning estimate; browser success is not claimed until
CI confirms it. Overall remains approximately 89%.
Next: after browser confirmation, shared-wall material take-offs for buildings.

### Uniform shared-wall material take-off

A separate lazy panel in whole-building quantities accepts an explicit uniform
planning material label and thickness, counts common construction spans once at
the lower room height and reconciles explicit linked voids once. Existing finish
areas keep both room faces. Unlinked openings intersecting shared height withhold
net/volume estimates; overlapping rooms also withhold unique gross area. Openings
above the lower room remain exposed voids. JSON/CSV include the profile, shared
source references, unresolved records and assumptions. Inputs are not persisted
wall assignments, and nominal area × thickness excludes junction corrections,
assemblies, elevations, waste, densities, costs and structural suitability.

Validation: 703 Node tests pass, including adjacency, linked/unlinked openings,
partial spans, unequal heights, elevated voids, rotated rooms, overlap handling,
source immutability, strict profile validation and exports. Production build,
bundle checks and packaged recovery pass. Entry/initial/total JS are
197.3/884.2/1218.4 kB; total allowance rises from 1215 to 1220 kB while startup
limits are unchanged. Browser coverage adds a separate-context fixture for blocked
then linked volume, export, thickness changes and project isolation; remote CI is
pending for this revision. The preceding full assisted-design workflow passed
both CI runs. Building design rises from 81% to 85%; overall remains about 89%.
Next: per-wall planning profiles and shared-material reconciliation.

### Per-wall planning profiles and shared-material reconciliation

The take-off panel accepts stable room/wall overrides on a default planning
profile. Shared spans require exactly matching trimmed material labels and numeric
thickness; conflicts show both sides and withhold grouped construction attribution
and net/volume totals. Matching spans/linked voids are counted once under their
material/thickness group. Existing overlap/opening checks remain enforced. V2
exports include explicit overrides, a wall ledger, groups and conflicts; removing
all overrides retains uniform v1 output. Profiles remain session-local, stale IDs
are rejected and no project schema/history changes are introduced.

Validation: 711 Node tests pass, including material/thickness mismatch, matched
shared doors, unlinked void blocking, exposed-wall thickness groups, stable room/
assignment ordering, stale/invalid assignments and v2 exports. Build, bundle and
packaged recovery pass. JS entry/initial/total are 197.3/884.2/1226.6 kB; total
allowance rises from 1220 to 1230 kB with unchanged startup/workspace limits.
Browser coverage adds conflict creation, thickness mismatch, reconciliation,
override removal and source isolation.

Preceding take-off CI failed because a floating Surfaces window intercepted Back
to room. The floor-plan view now teleports to a fixed overlay above desktop panels
so controls remain reachable; normal-click coverage remains intact. Remote CI
for this fix and profile workflow is pending. Building design rises from 85% to
89%; overall rounds to approximately 90%.
Next: source-bound save/reload of planning profiles without changing project data.

### Source-bound planning-profile save/reload

A separate bounded v1 planning file stores the default profile and scoped
overrides with source/payload hashes. Reload validates format, checksum, normalized
source and every assignment before replacing panel settings. Project/history data
are unchanged; files do not contain a project backup or cached quantities.
Conflicted/unresolved settings retain their withheld status after reload. Source
identity tolerates active-room selection and room-entry ordering while rejecting
changed normalized project content. Async settings/source changes invalidate work.

Validation: 717 Node tests pass, covering deterministic roundtrip, full restoration,
source identity, unresolved plans, tampering, stale/duplicate/invalid settings,
strict fields/versions/size and asynchronous snapshots. Production build, bundle
and packaged recovery pass. JS entry/initial/total are 197.3/884.2/1231.0 kB;
total allowance rises from 1230 to 1235 kB with unchanged startup limits. Browser
coverage adds export, close/reopen, complete reload and failed-import isolation.
Remote browser verification is pending; preceding profile/overlay CI was still
running during this increment. Building design rises from 89% to 92%; overall
remains approximately 90%.
Next: archived planning-file verification and frozen compatibility fixtures.

### Archived planning-file verification and compatibility fixtures

A separate panel verifies planning files without loading settings, preserving
current inputs/project/history. Reports distinguish integrity/source consistency
from quantity availability and expose hashes, scoped override count and blockers.
The bounded read-only check:wall-plan CLI returns the same report; require-available
policy can reject valid-but-withheld plans without treating them as corrupt files.
Independent Python/hand-specified v1 vectors freeze uniform, reconciled and
conflicted plans, invalid checksums/stale walls, exact hashes and report quantities.
A separately pinned manifest prevents silent regeneration of expected values.

Validation: 722 Node tests pass, covering frozen bytes/export reproduction, exact
reports, source identity, rejected vectors, CLI exit/evidence policy, bounded files
and immutability. Build, unchanged bundle limits and packaged recovery pass; JS
entry/initial/total are 197.3/884.2/1233.4 kB within the existing 1235 kB total
allowance. Browser coverage verifies archived available/conflicted plans against
current source without changing panel values, plus failed-file evidence clearing.
Remote verification is pending; both prior profile/overlay CI runs passed, and
planning reload CI was still running during this increment. Building design rises
from 92% to 95%; overall remains approximately 90%.
Next: explicit waste allowances and unit-rate cost estimates for material groups.

### Explicit waste allowances and material cost estimates

A separate lazy panel accepts explicit per-m³ rates and 0–100% waste for each
material/thickness group. Missing rates withhold the complete estimate; explicit
zero rates remain priced. Existing quantity/profile/opening/overlap blockers
withhold procurement and costs regardless of rates. Volumes quantize to nearest
micro-m³, waste rounds purchase volume upward, and BigInt half-up line rounding
produces safe integer minor-unit totals. EUR/USD/GBP/AUD/KES are explicit supported
two-decimal labels, without FX conversion. JSON/CSV retain rates, waste, quantities,
statuses and material-only scope. Inputs are session-local, excluded from planning
files, and create neither invoice nor purchase order.

Validation: 730 Node tests pass, including rounding, shared-group totals, missing
versus zero rates, profile/overlap blocking, invalid/stale/duplicate inputs,
exports and source immutability. Build, bundle and packaged recovery pass.
Entry/initial/total JS are 197.3/884.2/1241.9 kB; total allowance rises from
1235 to 1245 kB while startup/workspace limits remain unchanged. Browser coverage
checks the two-group 2418.08 estimate, explicit currency relabelling, export and
cost withholding/recovery on a shared conflict without project mutation.
One prior archived-planning CI run passed and the other was still running during
this increment; verification for this revision is pending. Building design rises
from 95% to 98%; overall remains approximately 90%.
Next: source-bound estimate input files for explicit cost/waste settings.

### Source/planning-bound estimate input save/reload

Cost settings now export currency, explicit rates and waste alongside a validated
planning snapshot, payload checksum and structured-estimate hash. Reload requires
the same source and default/override profiles, recomputes the estimate and only
then replaces cost inputs. It never silently changes planning/project/history
data. Missing/zero/conflicted states remain unchanged, stale async work rejects,
and failed imports preserve current values. Settings files are distinct from
existing unchanged planning v1 and cost-report v1 contracts.

Validation: 736 Node tests pass, including deterministic full roundtrip, profile/
source compatibility, missing/zero/blocked states, tampering and rehashed false
estimates, strict versions/fields/size and async snapshots. Build, bundle and
packaged recovery pass. JS entry/initial/total are 197.3/884.2/1246.8 kB; total
allowance rises from 1245 to 1250 kB with unchanged startup limits. Browser coverage
adds altered-input restoration, failed-import isolation, mismatched-plan rejection
and close/reopen reload. One preceding costing CI run passed and the other was
still running during this increment; remote checks here are pending. Building
design rises from 98% to 99%; overall remains approximately 90%.
Next: read-only archived cost-settings verification and frozen compatibility files.

### Read-only archived cost-settings verification

The cost panel and `check:wall-cost` CLI now verify archived cost inputs against
the source and embedded planning profiles without applying profiles, rates,
waste, project or history. Reports expose estimate/quantity status, missing rates,
minor-unit totals and hashes. Strict CLI availability rejects missing-rate and
blocked estimates while accepting explicit zero prices. Input size/regular-file
bounds and stale UI result protection remain enforced.

Independent Python JSON/SHA-256 fixtures pin priced (1700 AUD cents), missing-rate,
zero-price and conflicting-profile reports, corrupt checksums and rehashed false
estimates. Browser coverage checks successful/failed verification isolation,
current-profile independence, clearing, source mismatch and all frozen states.

Validation: 741 Node tests and all 5 CTest checks pass. Production build and bundle
checks pass: entry/initial/total JS 197.3/884.2/1249.6 kB within unchanged budgets.
Release packaging and all four packaged recovery scenarios pass. Browser smoke
could not launch locally: Playwright download returned HTTP 403 and the system
Chromium launcher points to a missing binary. Current revision browser CI remains
pending. Building design remains 99%; overall remains approximately 90%: this
adds verification depth without claiming all building workflows are complete.
Next: manufacturing machine-setup and fixture validation.

### Saved manufacturing fixture keep-outs

Optional per-design machine setup now retains up to 32 validated work-relative
fixture rectangles. Swept straight/rapid segments, cutter radius, tool-block
transitions and conservative full-circle arc bounds check fixture contact and
height. Conflicts report fixture identity per panel face and block individual
and combined NC export. Clear setups and absent fixture settings preserve NC
bytes. The designer adds rectangle editing/removal; the separate simulated
machine setup is unchanged. See MACHINE_SETUP.md for coordinate conventions and
conservative scope.

Validation: 746 Node tests pass, including persistence, invalid setups, swept
crossings, contact/height boundaries, arcs, face reporting and export gating.
Production build, bundle checks and packaged recovery pass. Entry/initial/total
JS are 197.3/885.1/1252.2 kB; initial allowance rises from 885 to 886 kB for saved
fixture validation, total from 1250 to 1255 kB for the setup UI and path checks.
Entry and lazy-workspace budgets are unchanged. Browser coverage adds fixture
creation, blocked export, clear placement and removal; local browser execution
remains unavailable, so current browser CI is pending. Both preceding archived
cost-verification CI runs passed. Manufacturing rises from 90% to 92%; the rounded
full-roadmap estimate is approximately 91%.
Next: face-specific fixture setups and a visible fixture overlay in the CAM view.

### Face-specific fixtures and CAM setup preview

Fixture rectangles optionally target face A or B; absent face selectors preserve
legacy both-face behavior. Machine diagnostics and individual NC gates now match
panel/face identity, so a clear face exports independently while aggregate
exports still reject any included conflict. The setup panel adds face selection
and a lazy SVG preview of machine travel, stock, applicable fixtures and XY cutter
paths. Conflict colors use the selected face's diagnostics. Preview paths are
capped at 2000 segments with an explicit notice; validation always checks all
segments. Coordinates use the selected machining face without a second mirror.

Validation: 748 Node tests pass, including selector persistence/validation,
legacy behavior and independent A/B export blocking. Build, bundle and packaged
recovery checks pass. Entry/initial/total JS are 197.3/885.2/1257.7 kB; total
allowance rises from 1255 to 1260 kB for the lazy overlay; startup and designer
limits stay unchanged. Browser coverage adds face switching, SVG filtering and
conflict color checks; current browser CI remains pending because local Chromium
is unavailable. Both preceding fixture-keep-out CI runs passed. Manufacturing
rises from 92% to 94%; overall remains approximately 91%.
Next: independent machine-setup compatibility fixtures and read-only setup reports.

### Independent machine compatibility and read-only setup reports

Hand-specified frozen vectors pin 10 cutter/fixture, clearance, face, arc, stock
and offset cases independently of generated NC. A separate minimal two-face
design fixture exercises reports and CLI validation. Reports bind normalized
source identity, retain machine settings and separate per-face diagnostics.
Statuses distinguish clear, blocked, disabled and no-program cases. Strict CLI
clearance rejects all but a nonempty, enforced and error-free CAM plan. File
reads are bounded to 1 MiB regular files. UI checks/export are read-only and
source edits invalidate old reports and stale async work.

Validation: 754 Node tests, production build, bundle checks and all four packaged
recovery scenarios pass. Entry/initial/total JS are 197.3/885.2/1260.6 kB; total
allowance rises from 1260 to 1265 kB for the lazy setup report; startup/designer
budgets stay unchanged. Browser coverage adds blocked/clear report export,
source invalidation and unchanged fixture inputs. Local Chromium remains
unavailable; current and preceding face-preview browser CI are still pending.
Manufacturing rises from 94% to 95%; overall remains approximately 91%.
Next: per-panel fixture assignments and printable setup sheets.

### Per-panel fixture assignments and printable setup sheets

Optional fixture `partId` assignments apply alongside face selectors. A shared
applicability rule drives CAM checks, previews and report counts. Missing/non-panel
references reject; panel deletion cleans scoped fixtures while preserving shared
ones. Duplicating a panel leaves its setup on the original. The report panel
exports source-bound A4 HTML setup sheets with stock, limits, fixture tables,
per-face diagnostics and fitted diagrams explicitly labelled not to scale.
User strings are escaped; print headers repeat on long tables. Source edits
invalidate report availability and discard stale sheet exports.

Validation: 758 Node tests, production build, bundle checks and all four packaged
recovery scenarios pass. New tests cover scoped exports, persistence, invalid
references, deletion/duplication, print source identity, escaping and source
snapshotting. Browser coverage adds per-panel selection, report counts, HTML
export and PDF rendering; local Chromium remains unavailable and browser CI is
pending. Entry/initial/total JS are 197.4/885.6/1266.4 kB; total allowance rises from
1265 to 1270 kB for the lazy printable module; startup/designer budgets stay
unchanged. Manufacturing rises from 95% to 96%; overall remains approximately 91%.
Next: distributed-production working calendars and duration estimates.

### Workshop working calendars and duration estimates

Capacity records optionally retain validated working weekdays and closure dates
with existing atomic/revision-controlled persistence. Legacy records without
calendars retain prior due-date behavior. Explicit closed dates have zero bucket
capacity; positive reservations are flagged without inventing utilization.
Separate estimates count full sheet work backwards from due dates using saved
capacity/calendars, with explicit missing/zero/out-of-horizon states and a 3660
date bound. Estimates do not allocate shared days or infer labour/machine hours.

Validation: 764 Node tests, production build, bundle checks and all four packaged
recovery scenarios pass. Calendar tests cover closure/weekend arithmetic, DST,
partial days, unknown/undated work, bounded search, candidate deduplication and
revision-safe persistence. Entry/initial/total JS are 197.4/885.6/1271.0 kB; total
allowance rises from 1270 to 1275 kB; startup/designer budgets stay unchanged.
Browser coverage adds calendar save/reload and closed-date/duration rows.
The preceding setup-sheet CI failed on an out-of-scope downloadText helper;
this revision moves the helper to shared script scope and resolves the download
page through the button locator. Browser execution remains pending CI because
local Chromium is unavailable. Distributed production rises from 80% to 84%;
overall remains approximately 91%.
Next: shared-capacity job allocation across working days.

### Shared-capacity working-day allocation

An explicit start date drives a bounded, read-only forward allocation preview.
Existing in-production jobs precede assigned work; due date and stable ID break
ties, and the proposed candidate follows all incumbents. Each workshop's eligible
dates share one sheet limit, including split jobs and leftover daily slots.
Closed days are skipped. Unknown settings, invalid dates, zero-sheet work,
partial/unallocated amounts and deadline misses are explicit. Partial work never
claims a completed finish date. Existing assignments/due dates remain unchanged.

Validation: 769 Node tests, production build, bundle checks and all four packaged
recovery scenarios pass. New tests pin ordering, candidate deduplication,
closed-day handling, independent workshops, allocation reconciliation, bounded
search and input immutability. Both previous calendar/helper-fix CI runs passed.
Current browser coverage checks explicit start, proposed allocation and closure
exclusion; local Chromium remains unavailable, so current browser CI is pending.
Entry/initial/total JS are 197.4/885.6/1275.6 kB; total allowance rises from 1275
to 1280 kB; startup/designer budgets stay unchanged. Distributed production rises
from 84% to 88%; the rounded full-roadmap estimate rises from 91% to 92%.
Next: save reviewed allocation plans with revision checks.

### Reviewed allocation persistence and revision checks

A separate saved-plan panel records reviewer-labelled snapshots of existing
active jobs. The server recomputes all allocation rows, checks the reviewed source
hash, rejects stale plan revisions/sources and rechecks inputs before atomic
replacement. Reload flags jobs/capacity changes while preserving the original
snapshot. Proposed work must first be assigned. Saving never modifies job
workflow, deadlines or machine reservations. Invalid stored replay/checksum data
is preserved with HTTP 422 and ALLOCATION_INVALID storage diagnostics.

Validation: 775 Node tests, production build and bundle checks pass. Store tests
cover competing revisions, source changes, stale detection, replay corruption,
API guards and changes during publication. All four packaged recovery scenarios
now verify the allocation snapshot alongside jobs/capacity. Both preceding
allocation-preview CI runs passed. Current browser coverage adds save/reload and
stale detection after workflow changes; browser CI remains pending because local
Chromium is unavailable. Entry/initial/total JS are 197.4/885.6/1280.5 kB; total
allowance rises from 1280 to 1285 kB for the lazy archive controls; startup and
designer budgets are unchanged. Distributed production rises from 88% to 91%;
overall remains approximately 92%.
Next: portable allocation archive export and verification.

### Portable allocation archive export and verification

A strict v1 envelope packages saved allocation metadata/snapshots with a checksum,
excluding runtime stale flags. UI and CLI verification validate metadata, hashes
and complete replay; reports separate consistency from matching/stale/unchecked
source context. Verification is read-only and failed checks clear old results.
Files are limited to 3 MiB; CLI input must be regular and remains unchanged.
Strict current-source mode requires context and rejects stale sources while
ordinary offline verification can report an internally consistent old plan.

Validation: 780 Node tests, production build, bundle checks and all four packaged
recovery scenarios pass. New tests cover roundtrip stability, no mutation,
asynchronous context snapshots, checksum corruption, rehashed false replay,
unsupported/malformed fields, bounds and CLI source semantics. Both preceding
saved-plan CI runs passed. Current browser coverage exports and verifies a plan,
rejects tampering without altering storage and checks stale context after workflow
changes; browser CI is pending because local Chromium remains unavailable.
Entry/initial/total JS are 197.4/885.6/1287.3 kB; total allowance rises from 1285 to
1290 kB for the lazy archive verifier; startup/designer budgets stay unchanged.
Distributed production rises from 91% to 93%; overall remains approximately 92%.
Next: customer/business billing import adapters and import receipts.

### Reference billing import adapter and receipts

The existing accepted-quote exchange now exports a checksummed packet containing
the selected saved quote and source manifest. A local reference receiver replays
the source, preserves integer amounts and rate denominators, and deduplicates the
stable quote key across re-export timestamps/restored job IDs. Conflicting reuse
of that key rejects without changing the prior ledger. Receipts bind target,
packet, draft and full source provenance and can be verified read-only. This is
a session-local reference receiver, not an external billing integration; it
creates no invoice number, tax calculation or payment entry. Existing billing
JSON/CSV contracts remain unchanged.

Validation: 786 Node tests, production build, bundle checks and all four packaged
recovery scenarios pass. New tests cover exact cents, 701 mm at 101 cents/metre
retaining its saved 71-cent amount, idempotency, restored IDs, conflicts,
rehashed false replay, receipts and bounds. Both preceding allocation-archive
CI runs passed. Current browser coverage adds packet import, duplicate handling,
receipt verification and failed-import isolation; browser CI is pending because
local Chromium remains unavailable. Entry/initial/total JS are
197.4/885.6/1295.5 kB; total allowance rises from 1290 to 1300 kB for the lazy
receiver; startup/designer budgets stay unchanged. Customer/business rises from
78% to 82%; overall remains approximately 92%.
Next: persist reference billing drafts and receipts with revision checks.

### Durable reference billing drafts and receipts

Reference imports now run on the server and persist drafts, source packets and
receipt history through atomic replacement. Expected revisions prevent lost
updates within the server process, same-key conflicts remain blocked and repeated
identical duplicate receipts do not grow history. Reads replay imports/receipts
and compare the complete ledger; corruption remains untouched with HTTP 422 and
BILLING_REFERENCE_INVALID diagnostics. The UI reloads durable state and selects
prior receipts; no job, quote status, invoice number or payment entry is changed.

Validation: 791 Node tests, production build and bundle checks pass. Store tests
cover restart reads, idempotency, concurrent revisions, unchanged failure bytes,
corrupt draft/receipt/revision data and API boundaries. All four packaged recovery
scenarios now verify billing drafts/receipts alongside jobs, capacity and saved
allocations. Both preceding billing-adapter CI runs passed. Current browser
coverage adds reload, saved receipt selection and panel reopen persistence;
browser CI remains pending because local Chromium is unavailable. Entry/initial/
total JS are 197.4/885.6/1295.8 kB within unchanged bundle budgets. Customer/business
rises from 82% to 85%; rounded overall progress rises from 92% to 93%.
Next: portable reference billing-store backup export and verification.

### Portable reference billing-store backups

A checksummed v1 envelope exports all reference drafts, source packets and
receipt history. Live store reads and backup verification share one validator,
including ordered import/receipt replay, unique receipts, revision/history counts
and exact derived ledger comparison. UI/CLI reports separate consistent replay
from matching/different/unchecked store context. Empty stores are supported as
empty backups. Verification changes no saved data and discards stale async
results; restore is not part of this increment.

Validation: 797 Node tests, production build, bundle checks and all four packaged
recovery scenarios pass. New tests cover deterministic roundtrip, complete
history, empty/different stores, context snapshots, rehashed false drafts/receipts,
malformed/future/oversized inputs and CLI strict-match semantics. Both preceding
durable-billing CI runs passed. Current browser coverage exports and verifies a
backup and rejects tampering without altering storage; browser CI is pending
because local Chromium remains unavailable. Entry/initial/total JS are
197.4/885.6/1303.3 kB; total allowance rises from 1300 to 1305 kB for the lazy
backup verifier; startup/designer budgets stay unchanged. Customer/business rises
from 85% to 87%; overall remains approximately 93%.
Next: restore verified billing backups into empty stores with revision checks.

### Verified empty-store billing recovery

The backup panel can restore a verified nonempty backup into a loaded empty
reference store. The server replays the backup again, checks expected revision,
shares the import queue and exclusively publishes a complete file without
replacing an existing path. Populated or changed targets reject with HTTP 409;
corrupt targets are preserved with 422. Empty backups are API no-ops. Draft IDs,
source packets, receipt history and source revision are preserved; jobs, quote
statuses and external billing systems remain untouched.

Validation: 801 Node tests, production build and bundle checks pass. New unit/API
tests cover successful recovery, post-restore deduplication, competing restore
publication, stale revisions, bad backups and corrupt-target preservation. The
packaged smoke passes all four existing recovery scenarios plus a portable
restore into a fresh directory, restart and non-overwrite rejection. Both preceding
billing-backup CI runs passed. Current browser coverage uses an isolated empty
server for restore and checks the original store is unchanged; browser CI remains
pending because local Chromium is unavailable. Entry/initial/total JS are
197.4/885.6/1304.2 kB within unchanged budgets. Customer/business rises from
87% to 89%; overall remains approximately 93%.
Next: Docker deployment with persistent storage and health checks.

### Docker packaging, persistent volumes and health checks

A multi-stage image builds/tests the native core and frontend, then runs the
production server as node with a read-only root and persistent /app/data volume.
Compose publishes on host loopback; explicit TERRATEC_HOST=0.0.0.0 enables the
container listener while source/archive startup retains its loopback default.
The health probe checks HTTP success/status with a bounded timeout. A dedicated
container CI harness exercises health, non-root/read-only execution, real native
API calls and full synthetic data retention after restart/container replacement.
Only uniquely named test resources are cleaned up; no image registry push occurs.

Validation: 805 Node tests, production build, unchanged bundle checks and all
packaged recovery scenarios pass. New health tests cover success, failed HTTP,
invalid responses, timeout and bind configuration. Compose YAML parses locally.
Docker/Podman and a daemon are unavailable in this execution environment, so
actual image and Compose validation are delegated to the new Container checks
workflow and are not claimed as locally passed. Both preceding billing-restore
CI runs passed. Entry/initial/total JS remain 197.4/885.6/1304.2 kB. Release readiness
rises from 86% to 90%; overall remains approximately 93%.
Next: confirm container CI and document operational deployment/recovery validation.

Container validation follow-up: both Container checks runs for implementation
commit `4e7c075` passed. The real image built successfully and ran with the node
user/read-only root; native API and saved project/customer/job/quote/calendar/
allocation/billing records survived restart and container replacement using the
same named volume. Compose configuration validation also passed in CI. Docker
remains unavailable locally; these are remote Linux-runner results.
Next: container volume backup and restore validation.


### Independent container volume recovery

The container smoke test now freezes writers and copies the full data volume to
a separate backup volume with byte-level SHA-256 manifest comparison. It deletes
the original, restores into an empty new volume, rejects nonempty destinations
without mutation, checks saved records and restarts the restored application.
Container checks run 47357232423 passed for ea06f3b, including independent
restore after original-volume deletion and restored-container restart. All 805
local Node tests pass. Release readiness advances from 90% to 91%; overall
remains approximately 93%. The earlier browser workflow has an Export JSON
download timeout in design-proposal verification, so full release validation
remains open. Next: fix the browser export timeout, then add an off-host backup
archive and restore runbook.


### Browser export burst stability

The smoke harness now tracks actual download events and paces repeated project
snapshots and shared export helpers, leaving headroom below Chromium's ten
downloads per second renderer burst limit. Real downloaded JSON remains the
source for mutation assertions; no export checks were replaced with internal
state access. Twelve consecutive project exports exercise repeated downloads.
Failures now include the editor status, button state and page errors, and click
and download promises are handled together. Both Foundation checks runs
47363057373 and 47363043776 passed for f58cee1, including the complete production
browser workflow and twelve-export regression. Container checks run 47363057413
also passed. Release readiness advances from 91% to 92%; the equal-weight rounded
roadmap estimate advances from 93% to 94%. These are planning estimates, not test
coverage or a public deployment readiness guarantee.

Chromium reference: `LocalFrame::ShouldThrottleDownload` in
https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/frame/local_frame.cc.
The earlier timeout was intermittent; pacing removes the harness's burst-limit
exposure while preserving actual browser download assertions.

Next: off-host container backup archives and a restore runbook.


### Portable container volume archives

Added a dependency-free offline volume archive CLI for export, verification and
restore, with bounded expansion, path validation, file/list checksums, empty-target
protection and staged publication. The runbook covers writer shutdown, private
archive creation, verification, transfer to an operator-selected host, recovery
with the matching image and a Compose override, diagnostics and rollback.
Container CI now restores a host archive after deleting all source volumes and
checks truncated/nonempty rejection and restart retention. Both Container checks
runs 47365509229 and 47365497535 passed for 84dc0fe, including the recovery Compose
mount-selection check. All 812 Node tests passed in the image build, including
seven archive tests. Full browser CI remains in progress; frontend code is
unchanged by this archive work. Release readiness advances from 92% to 93%; the
rounded overall roadmap estimate remains 94%. Off-host transfers are manual;
no destination account or scheduled transfer has been configured.

Next: backup inventory and retention controls.

### Backup inventory and retention

Added archive inventory and explicit keep-count retention with a read-only dry
run by default. Eligible UTC-named archives are verified before selection;
corruption, links, partial/unrecognized files and bad companions are protected.
Apply is bound to the reviewed inventory hash, coordinates with an exclusive
retention lock, rechecks candidates and keeps at least one verified backup.
Documentation covers plan review, paused external writers and interrupted
cleanup. Container smoke now exercises the runtime CLI against synthetic data.
Both Container checks runs 47367365090 and 47367348367 passed for 26cd050,
including non-root runtime inventory, dry-run and reviewed retention, archive
recovery and restart checks. All 820 Node tests passed locally and in the image
build, including eight retention tests. Current full browser CI remains in
progress; frontend code is unchanged. Release readiness advances from 93% to 94%;
the rounded overall roadmap estimate remains 94%. No user backup directory was
pruned during implementation; deletion tests use isolated synthetic fixtures.

Next: a repeatable restore-drill command with a saved health report.

### Repeatable restore-drill health reports

Added a restore-drill CLI that verifies an archive, restores into disposable
storage, runs startup/storage and loopback HTTP/native/static checks, reads
recognized records with existing validators, tests restart, verifies source/copy
integrity and cleans up before publishing a private report. Reports bind results
to archive and runtime-file hashes, preserve failures and never overwrite an
existing report. Container smoke covers success/failure, temporary cleanup and
preservation of configured live data. Both Container checks runs 47369709628 and
47369695023 passed for 59ec898, including passing/failed drill reports, cleanup,
source/live-data preservation, archive recovery and retention. All 828 Node tests
passed locally and in the image build, including eight restore-drill tests.
Current full browser CI remains in progress; frontend code is unchanged. Release
readiness advances from 94% to 95%; the rounded overall roadmap estimate remains
94%. These are planning estimates, not coverage or recovery certification.

Next: link restore-drill reports to backup inventory.

### Restore-drill links in backup inventory

Inventory can now read an optional reports directory, validate report consistency
and match archive hashes/totals to observed restore-drill claims. It exposes the
latest result, last passing result, runtime fingerprints and ignored/unmatched
reports. Later failures remain visible; incomplete passing claims are ignored.
Matching is read-only and does not change retention. Container smoke indexes
actual passing/failed drill reports and rejects an incomplete claim.
Both Container checks runs 47374066232 and 47374049448 passed for b00448d,
including real passing/failed report matching, incomplete-claim rejection,
restore drills, archive recovery and retention. All 836 Node tests passed
locally and in the image build, including eight report-index tests. Current
full browser CI remains in progress; frontend code is unchanged. Release
readiness advances from 95% to 96%; the rounded overall roadmap estimate remains
94%. Report claims remain unsigned and do not change retention behavior.

Next: optional retention protection for a backup with a matching passed drill.


### Optional drill-protected retention

Added explicit preserve-drilled retention that keeps the normal newest-count
set plus the newest verified archive with a matching historical pass, if needed.
No matching evidence blocks planning/apply. Policy options and the direct-entry
report-directory snapshot bind the reviewed plan; reports and backups must use
separate trees. Default retention stays unchanged. Unit/runtime cases cover
extra-copy preservation, stale report rejection and missing-evidence blocking.
Both Container checks runs 47377858281 and 47377843330 and both Foundation checks
runs 47377858370 and 47377843338 passed for 2f6c49f, including browser validation.
All 844 Node tests passed. Release readiness advances from 96% to 97%; overall
remains approximately 94%. No user backup directory was pruned; validation used
isolated synthetic fixtures.


### Recovery tools in extracted release packages

Release archives now include a standalone RECOVERY.md guide linked from INSTALL.
Package smoke will invoke the extracted archive/drill/inventory/protected-retention
CLIs from outside the application directory, without npm installation or a source
checkout at the install location. Both Foundation runs 47396759365 and
47396744512 passed the extracted-package checks for 420ec25, and both Container
runs 47396759413 and 47396744616 passed runtime recovery/protection checks. All
844 Node tests passed in CI. Current full browser jobs remain in progress;
frontend source is unchanged. Release readiness advances from 97% to 98%; the
rounded overall roadmap estimate remains 94%. Package evidence includes the
included guide, archive verification, saved drill report, inventory link and
reviewed protected deletion of only a synthetic middle archive.

Next: release archive checksums verified before extraction.


### Release archive checksums before extraction

Release packaging generates a SHA-256 companion, independent Node verifier and
pre-extraction VERIFY.txt, all included in CI release artifacts. Package smoke
verifies before each tar extraction and proves tampered, missing-checksum and
wrong-filename inputs leave a target empty. Unit coverage includes streaming,
malformed records, links and nonblocking rejection of special files. Checksums
are byte-integrity evidence, not signatures or archive-content safety checks.
Both Foundation runs 47400531237 and 47400514696 passed checksum generation,
standalone verification and package checks for 63ba538. Both Container runs
47400531548 and 47400514688 passed with all 852 Node tests. Malformed/tampered
archive inputs were rejected before extraction with the target remaining empty.
Current full browser jobs remain in progress; frontend source is unchanged.
Release readiness advances from 98% to 99%; the rounded overall estimate remains
94%. Checksums remain unsigned byte-agreement evidence.

Next: browser smoke against the extracted package's own server.


### Browser smoke against the extracted release server

Added a checksum-verified extracted-package browser test with a single packaged
server, external temporary data and fresh browser contexts. It checks native
geometry, project save/load, lazy furniture-design creation, JSON export,
persistence after process restart, local built assets and responsive screenshots.
External HTTP origins and browser/asset errors fail the test. Foundation CI runs
this focused check after browser installation, alongside the broader existing
production-source suite. Evidence is in package-browser.json and screenshots.
The local workspace lacks Chromium; runtime browser validation uses CI.

The first packaged-browser run exercised the UI successfully but rejected an
external Google Fonts stylesheet. DM Sans is now pinned as a build dependency
and bundled as local WOFF2 assets; its OFL notice ships in dist/fonts. The browser
check requires a packaged font request and retains its external-origin block.

Font packaging exposed a bundle-report issue: non-JavaScript manifest assets had
been counted as JavaScript. The report now separates asset types, preserves all
existing JS limits and applies a 60 kB local-font allowance (55.2 kB measured).
Production static serving includes WOFF2 MIME and readable license text.


Packaged-browser and local-font completion: both Foundation runs 47408452245 and
47408440395 passed for 65252f5, including packaged and full production-browser
suites, 852 Node tests, native checks, build budgets, checksums and extracted
recovery. Both Container runs 47408452220 and 47408440471 passed. The new browser
case exercised real geometry/save/load, lazy furniture creation, JSON export and
fresh-context persistence after restart, with local WOFF2 loading and zero
external HTTP origins. Desktop/mobile screenshots and package-browser.json are
in CI artifacts. Release readiness advances from 99% to 100% for the planned
local Linux delivery scope; overall remains approximately 94%. Additional
platforms and the other product milestones remain independently scoped.

Next: complete furniture editing → room placement → save/reload verification.


### Furniture editing and placement workflow

The packaged browser check now edits a carcass part/name/material, places the
design, applies room transforms, verifies atomic rejection of an invalid move,
resizes a linked design and rejects an out-of-room design edit. It then checks
the entire saved project through JSON export and a fresh-context reload after
server restart. Placed-design apply feedback names the actual item type.
Packaged-browser verification passed for 1f99f79 in Foundation run 47414596519.
The initial part selector also matched machining features; the corrected selector
targets part headers. All 852 Node tests, native checks, build budgets and extracted
package recovery passed. Both Container runs 47414596484 and 47414579023 passed.
Interiors and furniture advances from 88% to 90%; overall remains approximately
94%. Foundation run 47414596519 passed the full production-browser regression
and all remaining checks for 1f99f79.

Next: multi-room placement and linked-design updates.


### Multi-room shared furniture designs

The designer now counts placements across all rooms and explains that edits
update every copy. Deletion feedback covers the whole project. Room validation
errors identify the affected room and its ID, including an inactive room that
rejects a shared resize. Shared validation remains atomic.

Three new model regressions cover shared resizing with independent transforms,
inactive-room rejection without mutation, JSON round trips and deletion after
removing placements room by room. The extracted-package browser workflow now
places the same design in two rooms, checks the count and deletion guard,
resizes both copies, rejects a change that only the inactive room cannot fit,
and checks both rooms again after saving and restarting the server.
Local Node validation: 855 passing tests. The packaged browser workflow passed
in Foundation run 47417201320 for 04ccb36. The room selector now has an explicit
accessible name. Interiors and furniture advances from 90% to 91%; the rounded
overall roadmap estimate remains 94%. Foundation run 47417201320 also passed
the full production-browser suite, native checks, all 855 Node tests, bundle
budgets and extracted-package recovery. Container run 47417201247 passed.

Next: cross-room furniture copy/move workflow validation.


### Cross-room furniture clipboard workflow

Paste now resolves shared-design dimensions from the current project before
searching for free space. A session clipboard copied before a design edit can no
longer choose space using its stale footprint; missing destination designs are
rejected before placement. The clipboard and destination remain unchanged on
failure. Copy and cut retain their existing naming and fresh-ID behavior.

New model regressions exercise stale-design free-space search, unavailable
designs, too-low destinations, cross-room cut/paste, independent room undo/redo
and JSON persistence. The packaged browser workflow copies before a linked
resize, rejects paste in a low room, retries in another room, and checks copy,
cut/paste move, per-room undo/redo and complete restart persistence. Cut and paste
remain separate room edits; undo applies to the active room.
Local Node validation: 857 passing tests. The packaged browser workflow passed
in Foundation run 47508474252 for 60c117d, including restart persistence of the
complete moved/copied project. Interiors and furniture advances from 91% to 92%;
the equal-weight milestone mean is 94.5%, rounded to an overall estimate of 95%
(previously 94%). Foundation run 47508474252 also passed the full production-
browser suite, native checks, all 857 Node tests, bundle budgets and extracted-
package recovery. Container run 47508474251 passed.

Next: mixed cabinet/design group transfers and Plan placement.


### Mixed furniture groups and Plan placement

New model regressions verify cabinet/design group translation, rotations, names
and design links at a snapped Plan point, boundary rejection and an internally
overlapping mixed group after a linked design grows. Inputs remain unchanged.

The packaged browser check adds a cabinet through a real Plan click, copies the
mixed three-item group into another room, rejects an out-of-room click, cancels
with Escape, retries successfully, verifies rigid offsets and per-room undo/redo,
and checks the entire group after save/restart. No application behavior change
was needed for these cases. All 859 Node tests passed locally and in CI.
Foundation run 47509456979 passed the packaged browser workflow for e0d9778,
including the real Plan clicks and mixed-room save/restart verification. Native
checks, build budgets and extracted-package recovery passed. Foundation run
47509456979 also passed the full production-browser suite; Container run
47509456963 passed. Interiors and furniture advances from 92% to 93%; the overall
estimate remains 95%.

Next: mixed-group rotation and collision recovery.


### Mixed-group rotation and collision recovery

Two new model regressions cover mixed cabinet/design quarter turns, obstacle and
wall rejection, inverse turns, design-link preservation, history recovery and
JSON persistence. A rejected rotation does not mutate its room or create a
history entry.

The packaged browser workflow adds a real obstacle, excludes it with a Plan
Ctrl-click, rejects a rotation into it, verifies that undo removes the obstacle
rather than a phantom rotation, exercises obstacle redo/undo, retries the mixed
group rotation, checks the quarter-turn coordinates and retained IDs/links, then
checks rotation undo/redo and the rotated room after save/restart. Application
behavior is unchanged. All 861 Node tests pass locally and in CI. The packaged
browser workflow passed in Foundation run 47510218699 for 4149ddb, including
collision rejection without an undo entry, obstacle recovery, valid rotation,
undo/redo and rotated-room save/restart verification. Interiors and furniture
advances from 93% to 94%; overall remains approximately 95%. Foundation run
47510218699 passed the full production-browser regression, native checks, all
861 Node tests, build budgets and extracted-package recovery. Container run
47510218693 passed.

Next: shared-design edit undo/redo across rooms.


### Shared-design history across rooms

New model regressions exercise undo and redo with linked placements in multiple
rooms. Either direction can be rejected by an inactive room; project data and
the history cursor stay unchanged so the exact step remains available after
repairing that room.

The packaged browser workflow edits a shared design, checks every placement,
travels history after room switches, blocks both undo and redo through another
room's height, repairs the room and retries the same step. It verifies complete
snapshot equality after retry and save/restart, and confirms that fresh-session
designer history starts empty. History remains session-only. No application
behavior change was required. All 863 Node tests pass locally and in CI.
Foundation run 47514249763 passed the packaged browser workflow for 59c70ae,
including both blocked history directions, same-step retry, all-room propagation,
save/restart and fresh-session history checks. Interiors and furniture advances
from 94% to 95%; overall remains approximately 95%. Foundation run 47514249763
also passed the full production-browser regression, native checks, all 863 Node
tests, build budgets and extracted-package recovery. Container run 47514249746
passed.

Next: shared-design duplication and safe deletion across rooms.


### Finish-count audit — 5 December 2026

Added the proposed 18-package finish checklist with exit criteria, dependencies,
external gates and evidence references. Corrected stale solver/provider follow-ups;
no milestone percentage advances for this documentation audit. The percentages
remain historical estimates until the acceptance baseline is fixed. Next: R01.


### R01 concrete baseline — in progress

Prepared RELEASE_BASELINE.md and a validated three-room/two-design acceptance
fixture for the local workflow. Ubuntu 22.04/x64 and the locked Chromium tests
remain the established delivery baseline. Machine/controller and billing/AI
provider targets were requested; other wider target choices remain explicitly
open. R01 is not accepted; the finish counter stays 0/18 and percentages stay
frozen. Next independent work: R02 duplication/edit isolation and safe deletion.


### R02 local lifecycle acceptance — in progress

Added fixture-based model checks and a separate packaged-browser lifecycle
module. The UI creates a real duplicate, checks private IDs and independent
edits, places it, blocks original deletion while either room still refers to it,
cancels deletion confirmation on design switch, removes references and deletes
only the original. It then edits the surviving duplicate by keyboard at a narrow
viewport, saves and reloads through a fresh browser context after process restart.
The imported fixture keeps this case isolated from earlier smoke scenarios.
No application change was needed yet. Acceptance pending CI; percentages frozen.


### R02 accepted — local workspace/furniture lifecycle

Foundation run 47539379745 passed for 663ee9d: 865 Node tests, native checks,
build budgets, extracted-package recovery, fixture-based packaged UI lifecycle
and the full production-browser regression. Container run 47539379802 passed.
R02_ACCEPTANCE.md maps each scoped exit criterion to retained evidence, including
real UI duplication, independent editing, last inactive reference deletion guard,
confirmation reset, narrow keyboard controls and restart persistence. R02 is
accepted: 1/18 packages complete, 17 remain. R01 remains in progress; milestone
percentages stay frozen. Next: R03 solver/geometry boundary acceptance.


### R03 solver and geometry boundaries — in progress

Boundary acceptance found that local turn checks admitted a self-intersecting
star and a double-wound square. JavaScript and native validation now require
every non-endpoint vertex to lie strictly inside each directed edge's half-plane.
Both also use a 1e-9 m span margin to avoid rejecting a translated 0.1 m room due
to subtraction roundoff. Hard coordinate and dimension input limits are unchanged.

Frozen vectors preserve both defects and numerical limits. A deterministic
90-case matrix covers all 3–32 wall counts at three scales with analytic native
quantities, locked-point length edits and residual checks. Further cases cover
64/65 constraints, wall-count overflow/underflow, topology limits, invalid floats
and bounded 256-iteration infeasibility. The packaged browser imports a 32-wall
room, calculates native metrics, rejects the star without replacing the project,
then saves and reloads after process restart. Acceptance pending CI; scores frozen.


### R03 accepted — bounded solver and geometry

The star/double-wound-ring rejection and translated minimum-span corrections
passed Foundation run 47544060932 at 0d85a80: 8 native checks, all 871 Node tests,
build budgets, extracted-package recovery, maximum-wall UI/native acceptance
and the full production-browser regression. Container run 47544061052 passed.
R03_ACCEPTANCE.md records the deterministic 90-case geometry/constraint matrix,
frozen rejection vectors, count bounds, diagnostics and preserved atomicity.
R03 is accepted: 2/18 complete, 16 remain. Percentages stay frozen and R01 stays
in progress. Next: R04 building and quantity acceptance.


### R04 independent building/quantity acceptance — in progress

Added a hand-specified three-room fixture with partial adjacency, unequal
heights, an explicit shared door, exposed windows and a rotated separate room.
Independent expectations distinguish 98.4 m² finish faces from 96.2 m² unique
construction net area, verify mixed material volumes/waste and EUR 655.85, and
require five physical A4 portrait sheets at 1:20 with 10 mm overlap.

Model checks cover missing/zero rates, conflicting shared profiles, unlinked
voids, overlaps, active-room/order invariance and read-only reports. The packaged
UI case enters actual profiles/rates, downloads JSON/CSV and HTML sheets, renders
PDF output, checks per-room native geometry and reloads after process restart.
Acceptance pending CI; counts and percentages unchanged.

R04's first packaged run reached the correct EUR 655.85 estimate but the rapid
CSV export burst hit Chromium's download throttling. The packaged harness now
uses the same five-per-1100-ms download pacing policy as the existing source
browser suite; exports still use real controls and download streams. Application
calculation/export code is unchanged. R04 remains pending the corrected CI run.


### R04 accepted — independent building/quantity and print acceptance

Corrected Foundation run 47546290993 passed at b1108c0: 876 Node tests, 8 native
checks, build budgets, package recovery, real UI cost/report inputs and exports,
physical sheet/PDF checks, restart persistence and the full production-browser
suite. Container run 47546290984 passed. Artifact 15943816775 retains the R04
evidence; independent PDF inspection confirms 5 A4 pages within the stated
physical tolerance. R04_ACCEPTANCE.md maps the independent hand calculations
and blocked/zero/missing cases to their evidence.

R04 is accepted: 3/18 complete, 15 remain. No percentage increases; R01 remains
in progress. Next: R05 format/target selection (requested) and adapter work.


### R05 working adapter — building DXF / LibreCAD

Selected a bounded engineering target for continued R05 work: planar R2000
DXF building reference drawings with millimetre/north-up coordinates, explicit
source IDs and documented losses; separate from existing panel/CAM DXF. Added
a lazy export/read-only comparison UI, deterministic container template, negative
checks and independently resaved fixture. Local ezdxf audit/read/write passes
with zero errors/fixes. Actual LibreCAD PDF conversion uses the browser download
in CI; no consumer pass is claimed yet. R01 product target choices stay open.

The DXF widget has its own 35 kB lazy budget; existing entry/initial/base and
other lazy budgets remain unchanged. Runtime delivery still requires Node/native
only; Python/ezdxf/LibreCAD are test-only consumers. Counts/scores remain frozen
pending actual consumer and complete CI acceptance.

R05's first actual-consumer run exposed Ubuntu 22.04's LibreCAD 2.1.3 package,
which opens the GUI instead of providing the documented console converter. The
test target is now the official LibreCAD 2.2.1.5 x86_64 AppImage, verified against
the release SHA-256 and exact size before extraction/execution. No FUSE or system
installation is needed. UI/independent roundtrip passed; R05 stays unaccepted
until the corrected actual-consumer test succeeds.

The pinned AppImage's console mode was confirmed locally, but its bundled Qt
provides XCB rather than the offscreen plugin. CI therefore uses a private Xvfb
display for the real converter; no entity/parser/painter behavior is substituted.
The pinned AppImage is downloaded and checksum-verified successfully. Actual
render acceptance remains pending the corrected CI run.

## R05 accepted — 5 December 2026

Corrected source `1faf092` passed Foundation 47552128600 and Container
47552128661. Actual LibreCAD 2.2.1.5 rendered the browser-downloaded DXF and
ezdxf-resaved copy at the expected scale; retained artifact 15947025050 records
zero independent audit errors/fixes and both nonblank PDFs. See
[R05_ACCEPTANCE.md](R05_ACCEPTANCE.md). This supersedes the pending notes above.
Checklist: 4/18 accepted, 14 remain; percentage estimates remain frozen.
Next: R06 controller/machine target and supported output validation. R01 choices
remain open; the CAD engineering target is not recorded as user-confirmed.

### Selected providers: Stripe sandbox and OpenAI

The user confirmed Stripe sandbox and OpenAI API on 19 December 2026. R01 records these choices; R08/R09 remain open pending credentials, account/customer/tax mappings, an OpenAI model and real-provider acceptance evidence. The existing operator adapters now bound full HTTP exchanges including streamed bodies (Stripe: 15 s / 2 MiB; OpenAI: 20 s / 64 KiB), cancel failed streams and sanitize errors. Durable Stripe lost-response reconciliation remains intact.

An offline provider-status command reports configuration booleans without secrets or network traffic, is included in extracted archives, and never claims live acceptance. Private environment setup and explicit operator commands are documented in PROVIDERS.md.

Validation: 897 Node tests pass, including response overflow, stalled headers/body, invalid UTF-8/JSON, secret-safe errors and configuration states. Build/bundle checks and fresh archive installation, restart, replacement, offline recovery and packaged status checks pass. No acceptance count or frozen milestone estimate is increased by this preparatory batch.

### Repeatable selected-provider workflow checks

The operator CLI now checks OpenAI proposals through source-bound review, stale-source rejection and detached preview/apply/undo/redo, and Stripe sandbox drafts through persisted handoff, remote identity/totals reconciliation and completed-record replay without new create calls. Explicit --run-provider is required; credentials are checked before input is opened or network traffic begins. Project, billing and mapping files are bounded regular-file reads. The command is included in release archives.

These reports are local observations with acceptanceComplete:false. OpenAI editor application/receipt evidence and live Stripe interruption-recovery evidence still require separate operator acceptance; no finish package is closed by fixture-injected results.

Validation: 902 Node tests cover the existing suite plus detached workflow, stale/replay/remote-drift guards, explicit CLI gating, bounded input and a successful/refused CLI flow using an injected provider. Build/bundle and fresh extracted-package installation/restart/replacement/offline recovery and packaged command help pass. No provider credentials are configured here; real-provider execution remains the next action.

### Stripe sandbox interruption rehearsal

The optional stripe-recovery check simulates a lost invoice response, verifies
the persisted pending operation and requires the same remote invoice before
creating items. It reuses the totals and replay checks. Fixture tests cover
recovery, refusal of existing quotes, unresolved identity, transport failures
and CLI gating. R08 remains open pending sandbox execution and operator review.

### OpenAI editor receipt verification

The provider check can retain its exact proposal and report for explicit editor
review, preview and application. Offline verification binds the exported receipt
and both projects to that run. Browser smoke coverage now includes an injected
OpenAI response. R09 remains open for real provider execution and operator review.

### Acceptance board and R15 preparation

Run `npm run check:finish-plan -- --board` for all 18 current checklist states.
R08, R09 and R15 gained software checks while external evidence remains open.
The [offline R15 review](GRBL_DRY_RUN.md) compares retained NC files with 24
R06 reference variants, checks the named setup and flags interrupted trials.

### Workshop production dashboard

In Workshop job records, open Production dashboard. The board groups latest
revisions by their existing workflow state. Select a UTC planning date to see
booked minutes, deadlines and active sheet demand. Refresh after changing
reservations. The dashboard reads existing reservations and does not calculate
available capacity. Use the capacity plan and resource calendar for scheduling.

Open a card to view its components and latest saved quote. The printable HTML
sheet includes layout sizes, saved pricing, validation issues and inspection
history. Use the browser print dialog for PDF. Prices are estimates from the
saved quote. No actual machine usage or realized margin is inferred.

Component inspections are local to the browser origin, job ID, revision and
manifest hash. A rejection requires notes. Reinspection preserves history.
Only current reviewed, unblocked and nonterminal revisions allow edits.
Export the sheet before clearing browser data or changing devices. Inspection
notes are outside job backups, unauthenticated and unsuitable for concurrent
editing. They never authorize machine action or change fulfilment. R16 still
requires a real workshop pilot with reconciliation and recovery evidence.

### Parametric cabinet generator

In Furniture designer, open Parametric cabinet. Choose the overall dimensions,
board and sheet stock. Divide the clear width across one to six bays using
relative weights. Each bay can have adjustable shelves behind an open, single
or double front, or a stack of one to six drawers. Each drawer has a base,
two sides, a back and a front. Slide clearance is per side.

The live elevation shows finished fronts. The generated design stores panel
cores, with front edging deducted on four sides. The estimate uses the nested
sheet count and editable EUR rates for sheets, edging and hardware. It assumes
two hinges per door and one slide pair per drawer. Rates are illustrative and
independent of saved quotes. Labour, tax and other fittings are excluded.

Export the JSON plan to preserve generator inputs and the edge schedule.
Loading it recomputes geometry, nesting and costs. Creating a design commits
an independent editable copy after project size validation. Later edits to the
copy do not change the plan. Pull spacing produces one or two through holes per
front. Shelf-pin drilling uses blind holes on the corresponding inside faces.
All holes use a nominal 5 mm diameter. Hinge and slide drilling, attachment
joinery and motion clearance are outside this template. Review the fitting
specifications, assembly and machine setup before manufacturing.

This extends the R02 workspace after its scoped acceptance. It adds no release
gate and does not establish physical machine or workshop acceptance.

### Material optimization and cutting layouts

Open Project manufacturing → Material optimizer. Set optional per-sheet EUR
prices, add measured offcuts and choose Compare cutting plans. Trial kerf and
trim override batch settings only for this comparison. Blank fields retain
each batch's defaults. Grain lock forbids rotation and cannot relax a stock
restriction. X follows the stock length. Profile pieces remain on the existing
linear cut list.

The comparison reruns the baseline with the same constraints, then tries
different panel orders, guillotine split directions and rotation preferences
with and without local stock. It prioritizes placing all panels, then fewer
purchased sheets, lower input area, fewer pieces of stock and a larger usable
remainder. It is a heuristic. Batches receive compatible offcuts in batch order.
A physical label can appear at most once in a plan. The comparison handles
up to 1,000 panels and 100 locally stored offcuts.

Unused area includes trim, kerf and remaining rectangles. Purchase savings
assume free reuse of existing stock and require all prices and complete plans.
An incomplete optimized layout blocks label printing. Export comparison JSON
for exact coordinates or open the HTML labels in a browser to print. Verify
grain, dimensions and cut sequence before workshop use.

The comparison leaves job manifests, quotes and project layouts unchanged.
Inventory is browser-local and independent of project backups. It provides
no shared reservations. Remove pieces after use and measure actual remnants
before adding them. R16 retains the separate workshop pilot requirement.

### Customer sales and local orders

Open Customer sales in All job quotes. Filter by customer and choose a saved
quote. Linked customers are grouped by their stored ID. Unlinked quotes use
the normalized customer name, or job ID if there is no name. Review the
reference before using a name match. Compare saved amounts and quantities
within one customer and currency. Open saved revision returns to the existing
quote lifecycle controls. Restored job copies are included in quote counts.

Discount and tax are operator-entered estimates. Each step rounds to cents,
with tax applied after discount. Estimated profit uses the discounted amount
before tax minus the saved costing subtotal. Margin uses discounted revenue.
Export customer quotation produces printable HTML without internal notes,
costs or margin. Preview rates are temporary until order conversion.

Only an accepted customer quote on the latest original revision can become
a local order. Verify customer agreement to the displayed terms before
confirming. One order is allowed per job revision. Conversion freezes rates
and totals. Record received payments with unique references against that order.
There is no payment processing, invoicing, refund or automatic Stripe sync.
The original quote, billing exchange, job status and workshop assignment do
not change. Reported balances are grouped by currency.

Orders and payment entries live in sales-orders.json under the service data
directory. Preserve the full data directory including original jobs during
backup and recovery. Restoring an individual job creates a distinct copy
without orders. The single-service write queue prevents overlapping local
changes. A failed checksum or missing source blocks sales writes. The R08
provider trial and R16 workshop pilot remain open.

### Batch 05 of 12 — precision room editing

Select a wall and a reference in Saved constraints. The numeric angle is
the unsigned turn between the two A-to-B wall directions, strictly between
0° and 180°. Use parallel for collinear directions. Equal length is an
independent rule and can coexist with one angular rule per pair. Schema 9
stores both new rule types. Older readers that only understand parallel
and perpendicular may reject projects containing these rules.

Group corner edits use the first selected corner as the anchor. Match one
coordinate, reflect the anchor onto a second corner about a constant X or Z,
or translate selected corners by a common grid-rounded offset. These edits
are one-time operations. Selected corners stay pinned while other corners
may move to satisfy saved rules. The editor validates the complete room
before recording one history entry. R03 engineering changed without a
change to formal release acceptance.

### Batch 06 of 12 — assisted design

The active-room editor compares cabinet floor plans and editable panel
estimates, and accepts local dimension instructions. The command registry
now supports 19 operations. The OpenAI operator tool can propose layouts
and parametric edits through its optional --design mode. See
PROPOSAL_ADAPTER.md for the supported patterns and review workflow.
R09 still requires a real provider run and reviewed editor receipt.

### Batch 07 of 12 — production forecasts and measured returns

Open Project manufacturing → Material optimizer → Compare cutting plans →
Production time, scrap and cost. Replace the sample shop rates before using
Compare production priorities. Select a row to change the displayed cutting
layout and printable labels. Export production forecasts saves all three
layouts, assumptions and estimates in JSON. Existing quotes stay unchanged.

All three priorities try the same deterministic orders, optional rotations
and offcuts. An adaptive split also tries preserving the larger continuous
strip at each placement. Fewer rotations break otherwise equal scores.
Stock and offcut grain locks remain mandatory. Each batch prioritizes fitting
all panels, then purchases, scrap or time as selected. Offcuts are assigned
in batch order. These heuristics do not guarantee a global optimum.

- Recoverable area counts free rectangles meeting the minimum on both axes.
  Scrap is unused input area minus recoverable area, including kerf and trim.
- Minutes include setup per nonempty batch, handling per loaded sheet or
  offcut, handling per separation and split distance divided by cutting speed.
  No trim passes, tooling changes, machining, finishing or tax are included.
- Shop cost uses total minutes at the hourly rate. Stock cost counts new
  sheets only. Missing purchase prices leave totals unpriced. An incomplete
  layout cannot be forecast or reconciled.
- The six-panel regression case uses 1000 × 1000 mm sheets, 3 mm kerf and a
  150 mm minimum side. The purchase and scrap plans each need two sheets.
  Estimated scrap falls from 241771 to 129343 mm² in that example.

After cutting, select measured pieces to keep, give them unique labels and
confirm actual use. Updating inventory removes all offcuts consumed by the
selected plan and adds only the checked measured returns. Measurements
follow the displayed X/Y orientation and cannot exceed the free rectangle.
The update checks the browser-local stock snapshot. Reload and compare
again after a conflicting edit. This does not reserve shared stock or
establish R15 physical trial or R16 pilot evidence.

### Batch 08 of 12 — workshop dispatch

In Resource schedule, preview the selected jobs, machine/operator pairs
and UTC work windows. Open Workshop priorities and delivery, load the job
material requirements and enter available full sheets. Set priority from
0 to 9, prerequisites and calendar days for delivery. Compare dispatch
plans and switch between the listed and priority orders. Export both
plans as JSON for review. The comparison never saves reservations.

Both orders schedule ready jobs subject to dependencies. Priority order
tries higher priority first, then earlier due date, then shorter work.
This is a heuristic. Compare incomplete jobs alongside late counts.
Missing dates remain undated. A prerequisite releases its successors after
both its additional work and its last saved reservation. Times use UTC
and midnight at the end of a window is shown as 24:00 on that date.

Sheet counts come from the full latest manifest, including ongoing jobs.
Enter stock available to this queue, including sheets set aside for it.
The comparison separates workshops, material, thickness and sheet size.
A job consumes no stock if any required material is missing. Starting
a job holds its full requirement in that scenario, even for partial work.
Hardware, profiles, deliveries of future stock, offcuts and separate daily
sheet capacity targets are outside this calculation.

Workload bars cover open minutes within the selected windows. Amber shows
saved reservations, green shows proposed work and the remainder is free.
The comparison checks the saved schedule revision and active job versions
before running. Reload after external changes. R07 gains planning tools
while R16 still requires evidence from a workshop pilot.

### Batch 09 of 12 — Genmitsu 4040-PRO simulation

In the designer CNC plan, open Simulate Genmitsu 4040-PRO. Select a panel
face, set an assumed rapid rate, then play, pause, step by move, seek by
time or jump to a tool block or warning. The simulation loads on demand.
It uses CAM moves before post-processing, including complete helical bores.
The existing gantry bench remains available for exported NC playback.

The [standard-kit manual](https://m.media-amazon.com/images/I/B1FAjwwY5BL.pdf)
provides the nominal 400 × 400 × 78 mm envelope, 2000 mm/min maximum feed
and 9000 rpm spindle reference. The editable 1000 mm/min rapid estimate
is an illustrative planning input. The reviewer keeps the saved XY offset
or assumes a centered panel when machine limits are disabled. The Z check
compares the total commanded span with nominal travel. Actual work zero,
mounting clearance, tool reach and usable travel still need verification.

Brighter cyan indicates a deeper flat-cutter sweep clipped to the panel.
The view clips to nominal XY travel. Fixture warnings use conservative
swept boxes for the applicable panel and face. They can over-report
contact and do not model holders, gantry or undocumented clamps. Motion
time begins at the work origin at clearance and uses constant programmed
feed and assumed rapid rates. It excludes tool changes, dwell and acceleration.

The reviewer can display existing CAM failures and partial paths. Its
reference warnings are advisory. It never writes machine settings, enables
blocked exports, sends controller commands or satisfies R15 physical evidence.

### Batch 10 of 12 — order costs and profitability

Open Customer sales → Profitability and actual costs. The customer filter
applies to the dashboard and both reports. Conversion counts orders divided
by all original quotes, including drafts and alternative quotes. Restored
copies are excluded. Projects group orders by job ID and currency across
revisions. Each currency stays separate.

Select an order in Quote history. Record full materials including edging,
hardware, other costs, whole labour and machine minutes and separate hourly
rates. Avoid including operator time in both rates. The editable 20% initial
target is an example. Each timed cost rounds to cents once. Profit uses
discounted net order value less recorded cost. Variance equals actual cost
minus quoted cost. The target net price rounds cost divided by one minus the
target margin up to the next cent. A zero net value has no margin.

Each save adds a complete snapshot with a reference and server timestamp
in sales-orders.json. The latest snapshot supersedes previous figures.
Up to 100 snapshots per order fit within the existing shared 8 MiB limit.
Concurrent corrections require a refresh. Preserve the service data
directory when backing up. Job copies exclude financial history.

Order values represent local bookings. Payments and balances include tax.
Actual profit covers costed orders only, and project profit stays pending
until every order has costs. JSON includes currency and project summaries.
CSV provides one row per order. Both export the latest saved cost figures
in cents with hourly rates in cents per hour and targets in basis points.
Customer quotation output remains separate. Live billing evidence and
workshop acceptance remain open under R08 and R16.

### Batch 11 of 12 — quality and material traceability

Open Production dashboard, select a reviewed job and expand Quality checks
and rework. Quick inspections still live in the current browser. The new
checklist records events on the job revision in the service data directory.

The first saved quality entry activates completion checks for that revision.
Every component must then pass dimensions, material and grain, machining,
and surface and finish before workshop completion. Existing jobs without
saved quality entries retain their original workflow. Cancellation remains
available. A checklist does not establish physical acceptance or authorize
operation.

Record the material lot, operator and notes. A rejection includes a failed
category, severity and rework owner. Log a repair or replacement with the
resulting lot, then reinspect that lot. A failed reinspection may open
another repair cycle. Critical defects stay open until a complete pass.
The lot search retains both original and replacement references.

The service checks the manifest, revision and event count before appending
a numbered timestamped entry. Historical and closed revisions are read only.
There is room for 5000 entries per revision, including required follow-up
checks. Job backups include the history and retain the existing 16 MiB limit.
Restore validates transitions and completed checklists. Operator names are
self-reported. Export quality JSON for the component and lot summary with
history, or CSV for one row per event. R16 still needs a workshop pilot.

### Executive workshop report and release gaps

Run from the repository root against a private, consistent snapshot of the
workshop data directory. Keep the output outside that directory.

```sh
node scripts/executive-dashboard.mjs "$TERRATEC_DATA_DIR" > overview.html
node scripts/executive-dashboard.mjs "$TERRATEC_DATA_DIR" --json > overview.json
```

Open the HTML offline. Treat both outputs as confidential. JSON financial
values are integer cents per currency. The report shows the latest original
job revisions, flags untracked inspections, lists unmatched reservation keys
(which can be external references), and counts profit only for costed orders.
Restored copies are checked and excluded from operating totals. Missing data
is not evidence. The report reads files sequentially without locking writers.

Each stored job is exported and validated in memory, including revision
manifests and quality history. This tests export and import compatibility.
It cannot prove an external backup exists or detect every prior change to a
valid record. Orders and schedules are separate stores. Preserve those files
with the job directory. Inspect issues on exit status 1. Sales are withheld
if a job fails validation. An empty directory, open release stages and unmatched
reservation keys alone do not cause failure.

The synthetic order test covers quotation, scheduling, production, rejection,
repair, reinspection, costs, payment and restore. Run it with
`node --test server/sales.test.mjs`. Formal status comes from the finish
checklist. R08, R09 and R15 need external evidence. R16 depends on billing and
the machine trial. R17 requires integrated regression on one fixed revision
after prerequisites close. R18 requires a separate publication decision.
