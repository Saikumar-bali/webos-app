# AGENTS.md

## What this repo is

A website-to-webOS-TV app converter: user submits a URL, the system produces an
LG webOS `.ipk` that loads that site on a TV. Plus a Windows local agent that
installs/launches on a TV over the home LAN.

## Source of truth

`website-to-webos-tv-app-converter-roadmap.md` is the specification. Read it
before starting a phase — do not import it into memory (it is 1,000 lines and
would be billed every turn). Phase briefs live in `docs/phases/`.

## Hard rules

- **Phase gate.** Phase 0 must pass on physical hardware before any app code is
  written. Phases are sequential; never start the next one unasked.
- **Pinned toolchain.** Exactly one `@webos-tools/cli` version, recorded in
  `docs/feasibility-report.md`. Never auto-upgrade it.
- **No shell strings.** Spawn the CLI with a fixed executable plus an argument
  array. Never build a command string, never `shell: true`.
- **No user URL in the IPK** in managed-config mode. The launcher reads its
  destination from the config service at runtime.
- **No URL policy.** Any http(s) URL is valid: any host, any port, no allowlist,
  no blocklist, no ownership verification. See `docs/decisions/ADR-001-no-url-policy.md`.
- **Never fetch a user-supplied URL from the server.** That is what keeps
  ADR-001 safe. Adding any such fetch reintroduces SSRF and needs its own ADR.
- **Trusted template only.** Packaging inputs come from repo files, never from
  user-supplied content.
- **Secrets stay local.** TV passphrases, pairing tokens, and CLI private keys
  never leave the Windows machine and never reach logs, errors, or build
  metadata.
- **Honest status.** A check that was not executed is `UNVERIFIED`, never
  `PASS`. "Packages successfully" does not mean "works on the TV".

## Code rules

- Contracts first: shared schemas in `packages/contracts`, one primary
  validation system. No duplicated types.
- Vertical slices: each phase ships something runnable end to end.
- Minimum necessary code. No speculative abstraction, no feature flags, no
  backwards-compat shims. Unused code is deleted, not commented out.
- Validate at trust boundaries only: API edge, agent input, config payload.
- No comments that restate the code.

## Testing rules

Every feature ships with the tests that prove it, in the same change:

- unit for pure policy (URL rules, IP classification, validation),
- integration via Fastify `inject` with a fake CLI fixture (CI must not need a
  TV),
- negative security tests for anything touching URL fetching, auth, or the agent.

Then state exactly what was verified and how. Report blockers with repro steps.
Never invent a test result.

## Environment

Windows 11, Node v24.20.0, npm 11.19.0, 8 GB RAM. Target TV: LG 32LQ643BPTA,
which reports **webOS TV Lite 7.6.0** (hardware `HE_DTV_W22L_AFAAATAA`, a 2022
platform, 1.5 GB RAM) — not a 2024 model and not full webOS. Assume the reduced
web engine. Keep the local stack light — no Docker on the laptop for development.

## Commands

Local checks (Phase 1):

- `pnpm check` — lint, typecheck, and unit tests. Must pass before any commit.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` — individually.
- TypeScript is pinned to 5.x: `typescript-eslint` does not support 7.x yet.
- `pnpm --filter @website-to-webos/api start` — dashboard and API on
  `0.0.0.0:8787`. Set `CONFIG_BASE_URL` to the LAN URL the TV can reach, or the
  built IPK will point at `localhost`.

Verified in Phase 0 (see `docs/feasibility-report.md`):

- `ares-generate -t hosted_webapp -p "id=..." -p "version=..." -p "title=..." <dir>`
  — prompts interactively and exits 1 without `-p`.
- `ares-package <appDir> -o <outDir>` — build. `ares-package -I <ipk>` — inspect.
- `node scripts/dev-config-server.mjs` — serves `docs/phase0-fixtures` on
  `0.0.0.0:8899` with `Access-Control-Allow-Origin: *` and `no-store`.
- `ares-novacom --getkey -d tv` — run interactively; fails with piped stdin.
- `ares-install -r <appId> -d tv` then `ares-install <ipk> -d tv` — the update
  path. A plain install over an existing app left stale state that never ran
  `index.html`.
- `ares-launch -c <appId>` then `ares-launch <appId>` — `ares-launch` alone
  only foregrounds a running app, it does not reload.

Phase 1 fills in the rest; that update is part of Phase 1's exit criteria.
