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
