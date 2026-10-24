# Architecture

What exists today is Phase 0's proof plus Phase 1's contracts. Nothing here is
aspirational.

## Pieces

| Piece | State | Purpose |
|---|---|---|
| `webos/hosted-launcher-template` | built and proven on the TV | The IPK: fetches its destination, validates it, navigates |
| `packages/contracts` | exists, tested | Zod schemas shared by future API, worker, and agent |
| `scripts/dev-config-server.mjs` | working | Local LAN config endpoint for device tests |

## Launcher flow

1. `index.html` starts and shows a loading state.
2. It fetches `CONFIG_URL` with an 8 s abort, `cache: 'no-store'`,
   `credentials: 'omit'`, and a 64 KB response cap.
3. `launcher-core.js` validates the payload — object, `schemaVersion === 1`,
   `websiteUrl` parses, scheme is http or https. Nothing else.
4. On success it calls `location.replace`. On any failure it shows a reference
   code (`E01`–`E12`) and a focused Retry button, and does not navigate.

`launcher-core.js` is a classic script with no dependencies so it runs on the
TV's older engine, and it is loaded into a Node VM by its tests so the exact
bytes that ship are the bytes under test.

## Trust boundaries

- **The config endpoint is the only authority** over where an installed app
  goes. It must be HTTPS in production and access-controlled. It is not
  protected by an allowlist in the client — see ADR-001.
- **User-submitted URLs are never fetched by the server.** That is the reason
  the product can accept any host without SSRF exposure.
- **The TV app has no credentials** and no privileged API access. It reads
  config and navigates.
- **The local agent (not built yet)** will be the only component allowed to
  touch a TV, and only with a fixed operation allowlist.

## Deliberately absent

- URL policy, allowlists, ownership verification (ADR-001).
- Server-side fetching of any user URL.
- Databases, auth, API, build queue — Phase 2 onward.
