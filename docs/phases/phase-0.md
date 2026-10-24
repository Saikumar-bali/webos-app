# Phase 0 — Feasibility and risk burn-down

Paste this file as the task. Do not proceed to Phase 1 when it is done; report
and stop. Everything runs locally — no GitHub, no external hosting.

## Objective

Prove on the physical LG 32LQ643BPTA (2024) that the official webOS toolchain
can package a hosted web app, that it installs and launches, that it loads a
controlled site, and that changing a remote configuration value redirects the
**already installed** IPK without repackaging.

This is the riskiest assumption in the product. If it fails, the architecture
changes before any dashboard, database, or API exists.

## Preconditions (human)

- [ ] Developer Mode enabled on the TV, TV signed in, device name and passphrase
      on hand.
- [ ] TV and PC on the same LAN. The PC is at `192.168.81.100` on Wi-Fi.
- [ ] LG developer account available.
- [ ] Windows Firewall allows Node on TCP 8899 for private networks.

## Steps

1. **Record the baseline.** TV model, webOS version, firmware, region. Fill the
   toolchain matrix in `docs/feasibility-report.md`.
2. **Confirm the CLI.** `ares -V` must print `3.2.6`. Do not upgrade it.
3. **Serve the fixtures.** `node scripts/dev-config-server.mjs` — it prints the
   LAN URL. From the TV, open `http://192.168.81.100:8899/probe.html` in its own
   browser. If that fails, stop: nothing downstream can work.
4. **Configure the device.** `ares-setup-device` with the Developer Mode host,
   port, and passphrase. Confirm with `ares-setup-device -F`.
5. **Install and launch.** Install `.phase0/dist-dev/` IPK, then
   `ares-launch com.example.phase0 -d <device>`. Capture every error verbatim.
6. **Verify the happy path.** The TV shows `192.168.81.100` and
   `/probe.html?site=a`.
7. **Verify the failure paths.** Stop the config server; relaunch; confirm the
   error screen and its code. Then serve a deliberately invalid configuration
   (bad scheme, unlisted host) and confirm `E04` / `E07`.
8. **Prove the config change.** Edit only `docs/phase0-fixtures/config.json`:
   `?site=b` and bump `configVersion`. Relaunch without reinstalling. Confirm
   the path changed on the TV.
9. **Check for stale cache.** Force-quit the app and relaunch; confirm the new
   value is still used, not the old one.
10. **Confirm what is permanent.** Note which values are baked into the IPK and
    could not change without a rebuild.

## Unknowns to resolve, not assume

- Whether the TV reaches the PC on 8899 at all.
- CORS: what origin the app presents, and what the server had to send.
- Whether any `appinfo.json` field must declare external network access.
- TLS / mixed-content behaviour of this webOS engine.
- Cache behaviour of the config fetch across relaunch.
- How to read runtime logs from the TV with this CLI version.

Record each answer with the evidence that produced it. "Probably" is not an
answer.

## Exit criteria

The test IPK installs and launches on the physical TV, and a change to
`config.json` alone moves the installed app to a different destination. All of
it evidenced in `docs/feasibility-report.md`.

If this cannot be achieved, stop and report the blocker with reproduction
steps. Do not substitute a simulator, an emulator, or "should work".

**Known limit:** one PC is one hostname. This proves config-driven navigation,
not a cross-domain change. A true domain change needs two real hosts and is
deferred.

## Deliverables

- `docs/feasibility-report.md` filled in, with every result carrying evidence.
- One known-good sample IPK kept out of version control.
- Every CLI quirk the Phase 3 build engine must encode.

## Then

Update `AGENTS.md` "Commands" and the pinned CLI version. Stop and report.
