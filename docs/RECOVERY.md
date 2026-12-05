# Recovery from an extracted TerraTec release

Before extracting a downloaded release, follow the adjacent `VERIFY.txt` and
verify the `.tar.gz` against its matching `.tar.gz.sha256`. Linux/macOS checksum
tools or the separately supplied `verify-release.mjs` work before installation.
Stop on failure and keep the archive unchanged until extraction. Checksums do
not authenticate the publisher or validate archive paths/content safety.

This guide ships with the release. All commands below use the included `server/`
modules and Node.js >=22.12; no npm install, source checkout, Vite or compiler is
needed. Use a package built for your operating system/architecture and retain
that same application version when recovering its backups. Run commands from
the extracted application directory. Choose fixed external storage locations
once and reuse their absolute paths when replacing the application:

```sh
app_root="$(pwd)"
data_root="$(cd .. && pwd)/terratec-data"
backup_root="$(cd .. && pwd)/terratec-backups"
report_root="$(cd .. && pwd)/terratec-reports"
export TERRATEC_CORE="$app_root/build/terratec-core"
export TERRATEC_STATIC_DIR="$app_root/dist"
umask 077
mkdir -p "$data_root" "$backup_root" "$report_root"
chmod 700 "$backup_root" "$report_root"
TERRATEC_DATA_DIR="$data_root" node "$app_root/start.mjs"
```

The service starts on loopback port 3001 unless configured otherwise. Stop it
(Ctrl+C for the foreground process) and wait for every other writer to the same
data directory to stop before exporting an offline archive. Application files
and data are separate; do not extract a replacement over live storage.

## Export and verify

In the shell holding the path variables above, with writers stopped:

```sh
set -eu
set -C
backup_name="terratec-$(date -u +%Y%m%dT%H%M%SZ).ttbackup.gz"
node "$app_root/server/volume-archive.mjs" export "$data_root" \
  > "$backup_root/$backup_name.partial"
node "$app_root/server/volume-archive.mjs" verify \
  < "$backup_root/$backup_name.partial"
node --input-type=module -e \
  "import {linkSync,unlinkSync} from 'node:fs'; linkSync(process.argv[1],process.argv[2]); unlinkSync(process.argv[1])" \
  "$backup_root/$backup_name.partial" "$backup_root/$backup_name"
```

Publication uses an exclusive same-directory link, preserving existing final
files. A failed export or verification stops publication. Investigate before restarting
the original service. Keep the matching package, archive and recovery reports
on independent storage using your own transfer/retention arrangements. This
archive format is gzip-compressed JSON, not tar. Version 1 accepts at most
128 MiB compressed/expanded JSON and 20,000 entries. Base64 uses part of that
budget. Links/special files are rejected. Checksums detect corruption without
establishing authorship or encrypting data. The optional `.sha256` companion
used by inventory can be generated with your operating system's checksum tool;
internal archive verification itself needs only Node.

## Drill without replacing live data

```sh
report_name="drill-$(date -u +%Y%m%dT%H%M%SZ).json"
node "$app_root/server/restore-drill.mjs" "$backup_root/$backup_name" \
  "$report_root/$report_name" --core "$app_root/build/terratec-core" \
  --static "$app_root/dist"
node "$app_root/server/backup-retention.mjs" list "$backup_root" \
  --reports "$report_root"
```

The drill restores into private temporary storage, exercises startup/storage,
recognized records, native geometry, static entry/assets and loopback HTTP,
restarts the isolated service, checks source/copy hashes and removes the copy.
It ignores `TERRATEC_DATA_DIR`, `TERRATEC_HOST` and `PORT` as restore/listener
selectors. Reports are published privately without overwriting existing files.
Handled failures save a failed report and exit nonzero when the report location
is usable. An interrupted process or power loss can leave a private temporary
copy/report file; a missing or incomplete report is not a pass. Allow enough
memory and temporary disk space. Current job validation also retains its 16 MiB
portable-job limit. Empty data sets and stale allocations produce warnings.

Inventory matches compressed/manifest hashes and totals, not paths. It shows
the latest matching result and `lastPassed`, including when the latest result
failed. These are unsigned local report claims, not proof of authenticity,
freshness, current-runtime compatibility, browser correctness or successful
cross-version migration. Inspect report warnings and fingerprints.

## Restore into a fresh destination

Choose a new directory; keep the original data and source archive intact:

```sh
restored_root="$data_root-recovered"
mkdir "$restored_root"
node "$app_root/server/volume-archive.mjs" restore "$restored_root" \
  < "$backup_root/$backup_name"
TERRATEC_DATA_DIR="$restored_root" node "$app_root/server/storage-check.mjs"
TERRATEC_DATA_DIR="$restored_root" node "$app_root/start.mjs"
```

Existing nonempty restore destinations are rejected. After an interrupted
restore, inspect that destination and use another fresh directory; publication
is not atomic across power loss. Check the service, saved projects/history,
customers, jobs, quotes, capacity, allocation and billing, then restart and
check again. Diagnostics and a drill do not certify every business invariant.
Only switch normal startup to the recovered path after the operator has checked
it. Rollback uses the retained original data with its matching original package;
historical binary/schema migrations are outside this guide's guarantee.

## Review retention before applying it

Default count retention keeps the newest verified UTC-named archives and never
intentionally removes the last verified backup. Protection can additionally
retain the newest verified archive with a matching historical passing report,
even if that archive's latest drill failed. A historical pass is not a resolution
of that later failure. The protected set can contain `keep + 1` archives. No
matching pass blocks protected cleanup. Use separate, non-overlapping backup and
report directory trees, and pause backup/transfer writers and report publishers.

```sh
policy_plan="$(mktemp)"
node "$app_root/server/backup-retention.mjs" prune "$backup_root" --keep 7 \
  --preserve-drilled --reports "$report_root" >| "$policy_plan"
cat "$policy_plan"
policy_sha="$(node --input-type=module -e \
  "import {readFileSync} from 'node:fs'; console.log(JSON.parse(readFileSync(process.argv[1],'utf8')).planSha256)" \
  "$policy_plan")"
node "$app_root/server/backup-retention.mjs" prune "$backup_root" --keep 7 \
  --preserve-drilled --reports "$report_root" --apply --plan "$policy_sha"
rm "$policy_plan"
```

Review `retained`, `remove`, `reclaimBytes` and `protection` before apply. Keep
plan files outside both trees. The hash binds policy, inventory and report
snapshot; changes require a fresh dry run. This tool's lock coordinates its own
apply processes, not external writers. Corrupt, partial, unrelated and linked
files remain protected; a bad checksum companion protects its archive too.
Deletion is not an atomic transaction. After a failure/interruption inspect
inventory and confirm no retention process is active before removing a stale
`.terratec-retention.lock` and replanning. Omit both protection/report options for
ordinary count retention; a reviewed plan cannot be reused with different flags.
No off-host destination, backup schedule or cleanup schedule is installed.


## Release browser verification scope

The repository's `test:browser:package` CI check verifies the tar checksum and
uses a fresh extraction with no node_modules or source checkout at the install
location. It starts the packaged server alone, exercises browser geometry,
project save/load, lazy furniture-design creation and JSON export, then reloads
the saved project from a fresh browser context after a server restart. Built
assets and API requests must use that server's origin. Desktop/mobile screenshots
and a JSON report are CI evidence. The test harness itself uses Playwright from
the development checkout; it is not an end-user runtime dependency. This focused
check supplements the broader production-source browser suite and does not
certify every UI workflow or browser/architecture.

DM Sans font files are bundled with the frontend; normal packaged editing does
not need Google Fonts. The font's notice and OFL are included at
`dist/fonts/DM-Sans-OFL.txt` and served under `/fonts/DM-Sans-OFL.txt`.
