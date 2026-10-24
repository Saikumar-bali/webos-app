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

The target TV runs **Chromium 87.0.4280.88** (webOS TV Lite 7.6, 1.5 GB RAM).
That is a 2020 engine, and sites must be tested against it rather than assumed
compatible.

Concretely, on `aagaam.in` the App Router homepage throws
`RangeError: maximumFractionDigits value is out of range` from
`Intl.NumberFormat("en-IN", { style: "currency", currency: "INR",
maximumFractionDigits: 0 })`. Chrome 87 leaves `minimumFractionDigits` at the
currency default of 2, so min > max throws; modern V8 clamps instead. Adding
`minimumFractionDigits: 0` fixes it. The site's own Next.js error boundary then
renders "Application error: a client-side exception has occurred", which is
easily mistaken for a webOS fault.

`/login` on the same site uses no currency formatting and renders correctly on
this panel.

The login page also fails to fill the screen, and that is a second
Chrome-87 issue rather than a wrapper fault. Its container is
`h-[100dvh]`; `dvh` units arrived in Chrome 108, so the declaration is invalid
and dropped, the element collapses to its content height (577 px), and the rest
of the panel shows the page background. The site ships exactly two such rules
(`h-[100dvh]`, `min-h-[100dvh]`). Adding `h-screen` alongside `h-[100dvh]` fixes
it everywhere: modern browsers keep the dvh rule, Chrome 87 falls back to
`100vh`, which the device reports as a correct 1080 px.

The `/store` portal uses different classes and fills the panel exactly,
confirming the app's viewport (1920×1080) is correct.


## Device debugging channel

The TV's `WebAppMgr` runs with `--remote-debugging-port=9998`, and it is
reachable on the LAN. `GET http://<tv>:9998/json/list` returns page targets and
a DevTools WebSocket URL that supports `Runtime.evaluate`,
`Runtime.consoleAPICalled`, `Runtime.exceptionThrown`, `Page.navigate`, and
`Page.captureScreenshot`. This is how console errors and screenshots were
obtained during Phase 0 without any TV-side tooling.

