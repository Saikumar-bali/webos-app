# Architecture

## Pieces

| Piece | State | Purpose |
|---|---|---|
| `webos/hosted-launcher-template` | proven on the TV | The IPK: fetches its destination, validates it, navigates |
| `packages/contracts` | tested | Zod schemas shared by API, build engine, and future agent |
| `packages/build-engine` | tested | Renders the template and runs the pinned `ares-package` |
| `apps/api` | tested | Projects, config versions, builds, artifact download, dashboard |
| `scripts/dev-config-server.mjs` | Phase 0 only | Hand-rolled endpoint; superseded by the API |

## Build → install flow

1. Dashboard (served by the API at `/`) creates a project: name, app ID, title,
   URL.
2. `POST /api/v1/projects/:id/builds` bakes
   `${CONFIG_BASE_URL}/api/v1/launcher-config/<projectKey>` into the launcher,
   renders `appinfo.json`, and spawns the pinned `ares-package` with
   `process.execPath` and an argument array — never a shell string.
3. The artifact is hashed and recorded; `GET /api/v1/builds/:id/artifact`
   streams it back.
4. The user installs the IPK once. From then on the app reads its destination
   from `/api/v1/launcher-config/<projectKey>` at every launch.

## Storage

`apps/api/data/db.json`, written atomically (temp file + rename), with IPKs
under `data/artifacts/`. Not Postgres: this is a single-user local tool on a
laptop with 8 GB RAM, and the roadmap's Phase 1 exit criterion is that the repo
runs with no external services. Swapping the store is a contained change to
`apps/api/src/store.ts`.

The dashboard is a static HTML page served by Fastify rather than React + Vite.
Same result, no second toolchain, no bundler in the loop. Revisit only if the UI
outgrows one page.

## Trust boundaries

- **The config endpoint is the only authority** over where an installed app
  goes. It must be reachable by the TV; today it is plain HTTP on the LAN with
  no authentication, which is acceptable only because both machines are on the
  same private network. Exposing it beyond the LAN requires auth first.
- **User-submitted URLs are never fetched by the server** (ADR-001). The only
  outbound call is to `ares-package`, a local process.
- **The TV app has no credentials** and reads only its own config.

## Known limitation

The target TV is webOS TV Lite 7.6 with 1.5 GB RAM. `aagaam.in` — Next.js 15,
Tailwind — renders and then hits webOS's "application load error" under memory
pressure. The wrapper is fine; the device is the constraint. Any product claim
must be scoped to this engine.
