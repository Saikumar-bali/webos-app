# Feasibility Report — Phase 0

Status: **PARTIAL** — the build path and the local config service are verified
on this machine. Nothing has touched a TV yet, so every hardware row stays
`UNVERIFIED`.

## Toolchain matrix

| Item | Value | Established by |
|---|---|---|
| TV model | LG 32LQ643BPTA (2024) | not yet read off the device |
| webOS version | | not yet read off the device |
| Firmware | | not yet read off the device |
| Region | | not yet read off the device |
| OS | Windows 11 | environment |
| Node | v24.20.0 | `node -v` |
| npm | 11.19.0 | `npm -v` |
| `@webos-tools/cli` | 3.2.6 | `ares -V` → `Version: 3.2.6` |
| Template | `hosted_webapp` | `ares-generate -l` |
| PC LAN address | 192.168.81.100 (Wi-Fi, default route) | `Get-NetRoute 0.0.0.0/0` |

Registry facts for the pinned version (`npm view @webos-tools/cli`):

- `dist-tags.latest` = `3.2.6`, published 2026-09-08.
- `engines.node` = `>=20.0.0`, `engineStrict: true`.
- License `Apache-2.0`.
- Node 24.20.0 satisfies the engine requirement; the LG installation page's
  Node 14–16 guidance is stale for this release.

## Findings on the installed CLI

1. **`ares-generate` is interactive by default.** The roadmap's example
   `ares-generate -t hosted_webapp .\site-wrapper` prompts `? app id
   (com.domain.app)` and exits 1 with no TTY. Properties must be passed with
   `-p`. Working form:
   `ares-generate -t hosted_webapp -p "id=..." -p "version=..." -p "title=..." <dir>`
2. **The official `hosted_webapp` template is a fixed redirect.** Its entire
   body is `<script>location.href='http://webostv.developer.lge.com/';</script>`.
   Generated files: `appinfo.json`, `index.html`, `icon.png`, `largeIcon.png`.
3. **`requiredACG` is absent from the generated `appinfo.json`** and the
   packager warns about it: LG requires it for submission eligibility even for
   apps that call no Luna APIs. Declaring `"requiredACG": []` removes the
   warning.
4. **The packaged control file carries a placeholder**
   `webOS-Packager-Version: x.y.x`. The IPK therefore cannot be used to prove
   which CLI built it; the build engine must record `ares -V` itself.
5. **The `postinstall` script is a no-op on Windows** (it only `chmod`s config
   files on macOS/Linux), so npm 11.19 skipping unapproved install scripts did
   not affect this install.
6. **Builds are not byte-reproducible.** Two packages from identical inputs
   produced different IPK hashes (`afbbf4dc…` vs `3a695f2d…`), and both
   `control.tar.gz` and `data.tar.gz` differed. The extracted payload, however,
   hashed identically (`f6d27ff9…`), so only archive and gzip metadata vary.
   The build engine must not treat the IPK hash as an input fingerprint; hash
   the payload, or normalise mtimes before packaging, if reproducibility is
   claimed.
7. **The IPK layout is an `ar` archive**: `debian-binary` (4 B),
   `control.tar.gz`, `data.tar.gz`, with the app under `usr/palm/`.

## Local-only configuration service

GitHub and any external hosting are out of scope. The configuration endpoint
runs on this PC:

```
node scripts/dev-config-server.mjs    # 0.0.0.0:8899, serves docs/phase0-fixtures
```

Locally verified (`curl`):

- `200` with `access-control-allow-origin: *` and `cache-control: no-store`.
- Correct content types for `.json` and `.html`.
- Raw traversal `--path-as-is /../package.json` → `400`; percent-encoded form
  cannot resolve and returns `404`.

Dev build recipe (rebuilds the IPK that points at the LAN endpoint):

```powershell
Copy-Item webos\hosted-launcher-template .phase0\dev-build -Recurse -Force
$p = '.phase0\dev-build\index.html'; $c = Get-Content $p -Raw
$c = $c -replace 'https://REPLACE-ME.example/config.json','http://192.168.81.100:8899/config.json'
$c = $c -replace 'var ALLOW_HTTP = false','var ALLOW_HTTP = true'
Set-Content $p $c -NoNewline -Encoding UTF8
ares-package .phase0\dev-build -o .phase0\dist-dev
```

**Consequence:** a single PC is a single hostname. A local test proves that an
*installed* IPK follows a server-side config change without a rebuild. It does
**not** prove a cross-domain change, which needs two real hostnames later.

## Packaging results

| Build | Input | Size | SHA-256 |
|---|---|---:|---|
| strict A | `webos/hosted-launcher-template` | 23,431 B | `afbbf4dc942b683af332c72831fd52761926ab07eb9e639c810b9721512baf90` |
| strict B | same, rebuilt | 23,431 B | `3a695f2d72073d63528316363ddfa1a409f2cbf508716f272e53c7207b1f6510` |
| dev | dev copy, LAN URL, `ALLOW_HTTP = true` | 23,410 B | `918dccddd75c208c7350af70768ab323b92cea2e814a741a05b2beba0078bf8b` |

`ares-package -I` confirmed a valid `control`, `packageinfo.json`, and
`appinfo.json` in every build.

## CLI behaviour as observed

| Command | Verified usage | Notes |
|---|---|---|
| `ares-generate` | `-t <template> -p key=value <dir>` | interactive without `-p` |
| `ares-package` | `[APP_DIR] -o <outdir>`, `-i`/`-I <ipk>` to inspect | exit 0 on success |
| `ares-setup-device` | `-a NAME -i "key=value"`, `-l`, `-F`, `-f` | keys: description, host, port, username, privatekey, password, default |
| `ares-install` | `<ipk> -d <device>`, `-l`, `-F`, `-r <appId>` | |
| `ares-launch` | `<appId> -d <device>`, `-c <appId>`, `-H <dir>` host mode | also `-s <version>` simulator |

`ares-launch -H <dir>` runs an app from a directory without installing it. That
is useful for iteration, but it launches a fixed host app
(`com.sdk.ares.hostedapp`) and is not evidence that our IPK installs.

## Launcher status

`webos/hosted-launcher-template/index.html` (~45 lines of logic) validates
`schemaVersion`, HTTPS (or HTTP only when `ALLOW_HTTP` is set at build time),
absent credentials, non-empty `allowedHosts`, and host membership before
`location.replace`. Failures show a code (`E01`–`E12`) and a focused Retry
button.

**No automated test covers this logic yet.** It is inline in HTML and will move
into `packages/` with unit tests at Phase 1. Until then it is unverified code
that happens to package.

## Results

| # | Check | Result | Evidence |
|---:|---|---|---|
| 1 | IPK packages without error | **PASS** | `ares-package` exit 0, `Success` |
| 2 | Dev config server serves JSON with CORS | **PASS** | `curl` 200 + `access-control-allow-origin: *` |
| 3 | Dev config server blocks path traversal | **PASS** | 400 raw / 404 encoded |
| 4 | Device configured via Developer Mode | UNVERIFIED | needs TV |
| 5 | IPK installs on TV | UNVERIFIED | needs TV |
| 6 | App launches | UNVERIFIED | needs TV |
| 7 | Launcher fetches config over the LAN | UNVERIFIED | needs TV |
| 8 | Launcher navigates to the configured URL | UNVERIFIED | needs TV |
| 9 | Magic Remote navigation on the loaded site | UNVERIFIED | needs TV |
| 10 | Back / reload behaviour documented | UNVERIFIED | needs TV |
| 11 | Error screen on unreachable config | UNVERIFIED | needs TV |
| 12 | Error screen on invalid payload | UNVERIFIED | needs TV |
| 13 | Config change alone moves the installed app | UNVERIFIED | needs TV |
| 14 | No stale cache defeats the config change | UNVERIFIED | needs TV |

## How to finish the hardware rows

1. Start `node scripts/dev-config-server.mjs`; confirm the TV can open
   `http://192.168.81.100:8899/probe.html` in its own browser.
2. Configure the TV with `ares-setup-device` using Developer Mode details.
3. `ares-install .phase0/dist-dev/com.example.phase0_0.0.1_all.ipk -d <device>`
4. `ares-launch com.example.phase0 -d <device>`
5. The TV should show `192.168.81.100` and `/probe.html?site=a`.
6. Edit only `docs/phase0-fixtures/config.json` to `?site=b`, bump
   `configVersion`, relaunch the app, and confirm the path changed.
7. Record CORS headers the TV needed, and whether the TV reached the PC at all.

The dev IPK ships `ALLOW_HTTP = true`. That is a development build; a green
result here does **not** validate the production HTTPS path.

## Open questions

- Does the TV reach the PC on port 8899 at all (firewall prompt)?
- What origin does the app present, and does it need CORS?
- Does `appinfo.json` need any declaration for external network access?
- TLS / mixed-content behaviour of this webOS engine.
- Cache lifetime across relaunch — `cache: 'no-store'` is set but unproven on
  the device.
- Runtime log access: `ares-log` exists in this CLI version; usage unverified.

## What is baked into the IPK

| Value | Changeable without rebuild? | Why |
|---|---|---|
| Config service hostname | No | constant in `index.html` |
| Project public key | No | constant in `index.html` |
| App ID | No | `appinfo.json` |
| Title / icon / version | No | `appinfo.json` |
| Website URL | **Yes** | read from config at launch |

## Blockers

None. Everything remaining needs the physical TV.

## Conclusion

The toolchain works on Windows with Node 24 and CLI 3.2.6. A managed launcher
IPK builds, packages, and is served a configuration by a local endpoint. The
product assumption — that an installed IPK follows a server-side change — is
still **unproven**, and a fully local setup cannot prove the cross-domain case.
