# Docker deployment and persistent storage

The repository includes a multi-stage Dockerfile and `compose.yaml`. The build
stage uses Node 22 on Debian Bookworm, compiles the native C++ core, runs CTest
and the Node suite, and builds/checks the frontend. CMake, C++ tools and Python
(the independent CSV/ZIP test readers) are build-stage dependencies. The runtime
contains Node, server/shared modules, built frontend and the native executable;
it needs no npm install or compiler at startup. The Node major/distribution tag
is pinned; a base-image digest is not currently pinned.

## Start locally

```sh
docker compose up --build -d
docker compose ps
docker compose logs --tail=100 terratec
```

Open `http://127.0.0.1:3001`. For a different host port:

```sh
TERRATEC_HTTP_PORT=8080 docker compose up --build -d
```

Compose publishes only on host loopback. Inside the container, the image sets
`TERRATEC_HOST=0.0.0.0`; normal source/archive startup still defaults to
`127.0.0.1`. The supported bind values are these two IPv4 addresses. This is a
local deployment configuration, not a public authenticated hosting setup.

The runtime runs as the `node` user, with a read-only root filesystem, a temporary
`/tmp`, dropped capabilities and no privilege escalation. The named volume mounts
at `/app/data`, matching `TERRATEC_DATA_DIR`. It contains projects, histories,
customers, jobs, capacity calendars, saved allocations and the reference billing
store. Named-volume initialization uses the image data directory's node-user
ownership. A custom bind mount must be writable by that container user (UID 1000).

## Stop, replace and recover

```sh
docker compose down
docker compose up --build -d
```

These commands keep the named data volume. Do not remove that volume when
retaining saved data. Default Compose project/service naming creates the volume
`terratec_terratec-data`; overriding the Compose project name changes its name.
Container replacement alone is not a backup. Stop writers before making an
offline full-volume copy; the existing portable job/allocation/billing exports
cover their own documented scopes rather than every stored collection.

Run full storage diagnostics when needed:

```sh
docker compose exec terratec node server/storage-check.mjs
```

## Health and validation

The image health check runs `node server/healthcheck.mjs` every 30 seconds with a
5-second request deadline, 6-second process timeout and 20-second startup grace.
It checks `/api/health` for HTTP success and explicit `status: ok`. This is a
liveness check; startup separately validates the native executable, static entry
and writable storage. Storage diagnostics are the deeper integrity check.

`npm run test:docker` requires a Docker CLI and running daemon. It builds a unique
local image, starts a non-root/read-only container with a unique named volume,
checks health/static assets/native geometry and writes synthetic project,
customer, job, quote, calendar, allocation and billing data. It verifies those
records after restart and replacement with the same volume. Test containers,
volume and image are uniquely named and removed by the harness. Evidence is
written to `test-results/docker-smoke.json`; no registry image is published.

The separate **Container checks** GitHub Actions workflow validates Compose and
runs that smoke test. Local environments without Docker can run Node/health,
build, bundle and package tests, but cannot establish container runtime behavior.
Container platform verification currently targets the Linux GitHub runner;
other architectures/engines require their own run.

The initial implementation was exercised successfully by both Container checks
runs for `4e7c075`: image build, Compose configuration, health, non-root/read-only
execution, native geometry and all persisted records passed through restart and
container replacement. The smoke harness also stops all writers, copies every stored file to a separate
backup volume, compares file sizes and SHA-256 hashes, deletes the original
volume, and restores into a fresh volume. It rejects a nonempty restore target
without changing it, verifies all records through the API, and restarts the
restored container. Evidence includes the complete file manifest. This checks
offline volume copies; off-host archive transfer and scheduled backups remain
separate operational work. Keep backup volumes on independent storage for
protection against host loss.

Independent volume recovery passed Container checks run `47357232423` for
`ea06f3b`, including recovery after deleting the original volume and a restart
of the restored application.

## Portable offline archives and off-host copies

`server/volume-archive.mjs` provides `export DIRECTORY`, `verify` (stdin), and
`restore EMPTY_DIRECTORY` (stdin). Version 1 is gzip-compressed JSON with binary
file contents, per-file SHA-256, and an entry-list checksum. It includes every
regular file and empty directory; links and special files are rejected. This is
a TerraTec archive, not a tar file. It has a 128 MiB compressed/expanded JSON
limit and 20,000-entry limit; base64 consumes part of that budget. Export fails
rather than producing a partial valid archive when these bounds are exceeded.
Checksums detect corruption; they do not establish authorship or encrypt data.
Restore uses private permissions owned by the runtime user, not original file
ownership or modes. Use the same application image version for recovery.

The following Bash/POSIX-shell example assumes the default Compose volume name.
Confirm the actual name with `docker inspect` before substituting a custom one.
Stop **every** writer, including other containers sharing the volume. There is
no live database snapshot or merge in this operation.

```sh
set -eu
set -C
umask 077
mkdir -p backups
chmod 700 backups
backup_name="terratec-$(date -u +%Y%m%dT%H%M%SZ).ttbackup.gz"
backup_image="$(docker compose images -q terratec)"
test -n "$backup_image"
docker compose stop terratec
docker run --rm --read-only --network none --cap-drop ALL \
  --security-opt no-new-privileges:true \
  --mount type=volume,source=terratec_terratec-data,target=/source,readonly \
  --entrypoint node "$backup_image" server/volume-archive.mjs export /source \
  > "backups/$backup_name.partial"
docker run --rm -i --read-only --network none --cap-drop ALL \
  --entrypoint node "$backup_image" server/volume-archive.mjs verify \
  < "backups/$backup_name.partial"
mv "backups/$backup_name.partial" "backups/$backup_name"
(cd backups && sha256sum "$backup_name" > "$backup_name.sha256")
docker compose start terratec
```

A failed command stops the example before publication or restart; investigate
and restart the original service when appropriate. Keep the matching image ID
or an immutable image reference alongside the archive. Transfer the verified
archive and checksum to an independent host using your configured backup
account, for example (replace the destination):

```sh
scp "backups/$backup_name" "backups/$backup_name.sha256" \
  backup-user@backup-host:/private/terratec-backups/
```

The repository does not configure an off-host account or schedule transfers.
Preserve permissions and apply your own retention policy on that host. Test a
retrieved copy; a copy remaining on the Docker host does not cover host loss.

## Restore drill from a retrieved archive

On the recovery host, make the matching runtime image available and set
`backup_image` to its image ID/reference. Set `backup_name` to the retrieved
filename, place both files in `backups`, then:

```sh
(cd backups && sha256sum -c "$backup_name.sha256")
docker run --rm -i --read-only --network none --cap-drop ALL \
  --entrypoint node "$backup_image" server/volume-archive.mjs verify \
  < "backups/$backup_name"
docker volume create terratec-recovered
docker run --rm -i --read-only --network none --cap-drop ALL \
  --security-opt no-new-privileges:true \
  --mount type=volume,source=terratec-recovered,target=/app/data \
  --entrypoint node "$backup_image" server/volume-archive.mjs restore /app/data \
  < "backups/$backup_name"
```

The new volume receives the image's writable node-user data directory. An
existing nonempty target is rejected, including a target left by an interrupted
restore. Do not retry into a partially restored volume; retain it for diagnosis
and use another fresh volume. Restoration validates the entire archive before
writing and stages its contents before publication, but does not promise atomic
recovery across process termination or power failure. Keep the source archive
and original data intact until the drill succeeds.

To use the recovered volume, create `recovery.compose.yaml`:

```yaml
services:
  terratec:
    image: ${TERRATEC_RECOVERY_IMAGE:?Set the matching backup image}
    volumes:
      - recovered-data:/app/data
volumes:
  recovered-data:
    external: true
    name: terratec-recovered
```

```sh
export TERRATEC_RECOVERY_IMAGE="$backup_image"
docker compose stop terratec
docker compose -f compose.yaml -f recovery.compose.yaml config
docker compose -f compose.yaml -f recovery.compose.yaml up --no-build -d terratec
docker compose -f compose.yaml -f recovery.compose.yaml ps
docker compose -f compose.yaml -f recovery.compose.yaml exec terratec \
  node server/storage-check.mjs
```

Check health, open saved projects/history and review customers, jobs, quotes,
capacity, allocations and billing. Restart the recovered container and check
again. Continue using the recovery override for future Compose operations;
normal Compose commands select the original volume. Keep the original volume
for rollback. The container smoke test performs the same archive-only recovery
with synthetic records after deleting every source volume, rejects a truncated
archive and nonempty destination without mutation, and checks restart retention.
The archive fixture is emitted under `test-results/volume-backup.ttbackup.gz`.

Archive-only recovery and the recovery Compose override passed both Container
checks runs `47365509229` and `47365497535` for `84dc0fe`. The image build also
passed all 812 Node tests, including seven archive tests.

## Backup inventory and reviewed retention

With Node.js >=22.12 on the backup host, inspect a local archive directory:

```sh
node server/backup-retention.mjs list backups
```

The report verifies each supported archive and lists its UTC filename timestamp,
compressed size, file count, stored data size and checksums. File contents are
not included. Only names of the exact form
`terratec-YYYYMMDDTHHMMSSZ.ttbackup.gz`, with a valid UTC timestamp, qualify for
retention. Sorting uses that timestamp, not filesystem modification time.
Archives copied from elsewhere must keep their original supported names.
Unrecognized names, partial files, directories, links, corrupt archives and
orphan checksum files stay protected. A paired `.sha256` file is optional; when
present it must be a regular file containing the matching `sha256sum` line for
that archive. A bad companion protects both files from cleanup.

Preview keeping the seven newest **verified** archives:

```sh
node server/backup-retention.mjs prune backups --keep 7
```

This is always a dry run unless `--apply` is supplied. The report includes
`retained`, `remove`, `reclaimBytes` and `planSha256`. Invalid archives never count
toward the keep total. Keep must be at least one, so retention never deliberately
removes the last verified backup. This is a count policy; it does not prove that
all retained snapshots contain different project versions or represent a
successful application-level recovery drill.

For an apply, save the plan **outside** the backup directory, review the exact
removal list, and pass its hash. Pause other backup/transfer writers in this
directory during planning and apply:

```sh
plan_file="$(mktemp)"
node server/backup-retention.mjs prune backups --keep 7 > "$plan_file"
cat "$plan_file"
plan_sha="$(node --input-type=module -e \
  "import {readFileSync} from 'node:fs'; console.log(JSON.parse(readFileSync(process.argv[1],'utf8')).planSha256)" \
  "$plan_file")"
node server/backup-retention.mjs prune backups --keep 7 --apply --plan "$plan_sha"
node server/backup-retention.mjs list backups
rm "$plan_file"
```

The hash binds the directory identity, keep count, inventory metadata and verified
archive/checksum bytes. Changes invalidate the plan before any deletion. Generate
a fresh plan after adding, replacing or transferring backups; plans are specific
to the same host/path and invocation environment. Only eligible old archives and
their matching companions appear in `remove`; retained and protected entries are
preserved. The CLI rechecks every candidate before deletion and coordinates its
own apply processes using `.terratec-retention.lock`. It does not lock unrelated
backup writers. An existing lock stops apply; after interruption, confirm that no
retention process is active before manually removing a stale lock and replanning.
Deletion is not an atomic multi-file transaction: interruption may leave some
approved files already removed, and the error report names completed removals
when the process can report them. Inspect inventory and replan after a failure.

Convenience aliases are `npm run backup:inventory -- backups` and
`npm run backup:prune -- backups --keep 7`. Use the direct Node commands when
capturing JSON, because ordinary npm output also contains script headings.
The runtime image contains the same CLI. If invoking it through Docker, mount
the backup directory read-only for inventory/dry runs and read-write for apply,
and run with the directory owner's UID/GID. Generate and apply plans through the
same route so their directory identity/path remains consistent.

Container CI exercises inventory, dry-run and reviewed apply as the runtime's
non-root user using synthetic archives. It checks that only the oldest verified
archive/companion are removed while the newest valid archive, a newer corrupt
archive, an interrupted file and an unrelated file remain intact. No schedule or
off-host deletion policy is installed by these commands.

Runtime retention passed both Container checks runs `47367365090` and
`47367348367` for `26cd050`. These runs passed all 820 Node tests and verified
archive recovery, restart persistence and retention as the runtime's non-root
user using isolated synthetic backup volumes.
