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
