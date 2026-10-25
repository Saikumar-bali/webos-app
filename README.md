# Website → webOS TV app

Turn any website into an LG webOS `.ipk`. The installed app reads its
destination from a config endpoint at every launch, so changing the website
never requires rebuilding or reinstalling the package.

## How it works

1. The dashboard creates a project: app ID, title, and website URL.
2. The build engine renders a trusted launcher template, bakes in
   `…/api/v1/launcher-config/<projectKey>`, and runs the pinned
   `@webos-tools/cli` packager.
3. You install the IPK once on the TV.
4. On every launch the app fetches its current URL and navigates to it.
   Changing the URL in the dashboard takes effect on the next launch.
5. If the config service is unreachable, the app opens the last known URL
   instead of failing. It only falls back on a network failure — an invalid
   config still fails closed with an error code.

## Requirements

- Node 24, pnpm 10
- The webOS CLI is pinned as a project dependency — no global install needed
  for building
- For installing on a TV: LG Developer Mode enabled, and the CLI's device key
  fetched with `ares-novacom --getkey -d <device>`

## Run

```powershell
pnpm install
pnpm check                                    # lint, typecheck, tests

$env:CONFIG_BASE_URL = 'http://<your-lan-ip>:8787'
pnpm --filter @website-to-webos/api start
```

The dashboard is at `http://<your-lan-ip>:8787`.

`CONFIG_BASE_URL` must be an address the TV can reach. If you leave it as
`localhost`, the built IPK will point at itself and the app will fail on the TV.

## Install on the TV

```powershell
ares-setup-device                       # add the TV: port 9922, user prisoner
ares-novacom --getkey -d tv             # interactive; fails with piped stdin
ares-install -r <appId> -d tv           # remove first — stale state otherwise
ares-install <file>.ipk -d tv
ares-launch <appId> -d tv
```

`ares-launch` on its own only foregrounds a running app. To force a reload use
`ares-launch -c <appId>` then `ares-launch <appId>`.

## Debugging the app on the TV

`WebAppMgr` exposes the DevTools Protocol on `http://<tv>:9998/json/list`.
Console output, exceptions, navigation, and screenshots are all available
there. `ares-log` is not supported on the `tv` profile.

## Testing locally

The `.ipk` cannot run on a PC without the webOS TV Emulator (VirtualBox plus
LG's image). The launcher itself can be tested in a browser:

```powershell
tar -xf app.ipk -C .phase0/ipk-raw
tar -xzf .phase0/ipk-raw/data.tar.gz -C .phase0/ipk-extracted
$env:ROOT = '.phase0/ipk-extracted/usr/palm/applications/<appId>'
node scripts/dev-config-server.mjs
```

Open `http://127.0.0.1:8899/` — the launcher fetches config from the API and
navigates exactly as it does on the TV.

## Known limits

- Target device is **webOS TV Lite 7.6 / Chromium 87**. Sites using modern
  features (e.g. `dvh` units, newer `Intl` options) can break on it. See
  `docs/architecture.md`.
- The server never fetches user-submitted URLs. Any http(s) URL is accepted;
  see `docs/decisions/ADR-001-no-url-policy.md`.
- No authentication: the API binds to the LAN so the TV can reach it. Do not
  expose it beyond a trusted network.
- The config URL is baked into the IPK at build time. If the laptop's IP
  changes, the built IPK points at a dead address and needs a rebuild. Reserve
  a static DHCP address for the machine hosting the API.
