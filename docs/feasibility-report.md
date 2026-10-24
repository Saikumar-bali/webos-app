# Feasibility Report — Phase 0

Status: **PASS on hardware** for the core assumption. Remaining untested items
are listed explicitly and none of them blocks Phase 1.

## Toolchain matrix

| Item | Value | Established by |
|---|---|---|
| TV model | LG 32LQ643BPTA — `product_id`, hardware `HE_DTV_W22L_AFAAATAA` (**W22 = 2022 platform**) | `cat /var/run/nyx/device_info.json` |
| webOS | **webOS TV Lite 7.6.0** (core `7.6.0-1901`), image `lib32-starfish-global-secured` | `cat /var/run/nyx/os_info.json` |
| Build | `20260829`, build id `1901` | same file |
| Manufacturing version | `04.60.91` | same file |
| Hardware | 1.5 GB RAM, 8 GB storage | same file |
| Kernel | `5.4.96-115.30.mole.2`, aarch64 | `uname -a` over SSH |
| TV address | 192.168.81.228, port 9922 | Developer Mode app |
| OS | Windows 11 | environment |
| Node | v24.20.0 | `node -v` |
| npm | 11.19.0 | `npm -v` |
| `@webos-tools/cli` | 3.2.6 | `ares -V` |
| Template | `hosted_webapp` | `ares-generate -l` |
| PC LAN address | 192.168.81.100 (Wi-Fi, default route) | `Get-NetRoute 0.0.0.0/0` |

Registry facts for the pinned version (`npm view @webos-tools/cli`):

- `dist-tags.latest` = `3.2.6`, published 2026-09-08.
- `engines.node` = `>=20.0.0`, `engineStrict: true`. Node 24 satisfies it; the
  LG installation page's Node 14–16 guidance is stale for this release.
- License `Apache-2.0`.

## Findings

### Build toolchain

1. **`ares-generate` is interactive by default.** The roadmap's example
   `ares-generate -t hosted_webapp .\site-wrapper` prompts for an app id and
   exits 1 without a TTY. Properties must be passed with `-p`.
2. **The official `hosted_webapp` template is a fixed redirect** —
   `<script>location.href='http://webostv.developer.lge.com/'</script>`. It is
   exactly the pattern the roadmap forbids.
3. **`requiredACG` is missing from the generated `appinfo.json`** and the
   packager warns about it. Declaring `"requiredACG": []` removes the warning.
4. **The packaged control file reports `webOS-Packager-Version: x.y.x`**, a
   placeholder. The IPK cannot prove which CLI built it; the build engine must
   record `ares -V` itself.
5. **Builds are not byte-reproducible.** Two packages from identical inputs
   produced different IPK hashes (`afbbf4dc…` vs `3a695f2d…`), and both inner
   tarballs differed. The extracted payload was byte-identical
   (`f6d27ff9…`). Hash the payload, or normalise mtimes, before claiming
   reproducibility.
6. **The IPK is an `ar` archive**: `debian-binary`, `control.tar.gz`,
   `data.tar.gz`, app under `usr/palm/`.
7. **`postinstall` is a no-op on Windows** (it only `chmod`s on macOS/Linux),
   so npm skipping install scripts caused no harm.

### Device and deployment

8. **`ares-novacom --getkey` fails when stdin is piped.** It failed twice with
   the passphrase echoed in and succeeded when run interactively.
9. **Device auth needs `privatekey` + `passphrase`, not `password`.** Setting
   `password` makes `ares-setup-device` delete the private key and fall back to
   password auth, which Developer Mode rejects. Working form:
   `ares-setup-device -m tv -i "privatekey=tv_webos" -i "passphrase=..."`
10. **`ares-log` is not supported on the `tv` profile.** Runtime logs are not
    reachable through it; the app's behaviour had to be observed via server-side
    request logs.
11. **`ares-install` over an existing install left stale state.** After
    reinstalling over the running app, it launched and showed a process but
    never executed `index.html` — no config request at all. `ares-install -r`
    followed by a fresh install fixed it immediately. Treat uninstall→install
    as the required update path until proven otherwise.
12. **`ares-launch` alone only foregrounds a running app**; it does not reload
    the page. `ares-launch -c` then `ares-launch` is required to get a fresh
    load. This matters for every future manual test.
13. **`curl` to the key server exposes the private key.** Fetching
    `http://<tv>:9991/webos_rsa` returns the encrypted key in plain text.
14. **The target TV is a 2022 model on webOS TV Lite, not a 2024 model.** The
    roadmap says "LG 32LQ643BPTA (2024)". The device reports hardware
    `HE_DTV_W22L_AFAAATAA`, webOS TV Lite `7.6.0` (platform code 7), 1.5 GB RAM,
    8 GB storage. Every compatibility claim, minimum-version assumption, and
    performance expectation must be based on webOS 7.6 LITE, which has a smaller
    web engine and API surface than the full webOS build. This is the single
    most consequential correction in this report.
15. **The web engine is Chromium 87.0.4280.88.** Reported by
    `navigator.userAgent` on the device. Five years behind desktop Chrome.
16. **The device exposes an open DevTools Protocol port.** `WebAppMgr` runs
    with `--remote-debugging-port=9998`, reachable on the LAN. It provides
    console logs, uncaught exceptions, `Runtime.evaluate`, `Page.navigate`, and
    `Page.captureScreenshot`. This is the only working way to see what the app
    is doing; `ares-log` is unavailable on the `tv` profile.
17. **Chrome 87 throws on `Intl.NumberFormat` currency with only
    `maximumFractionDigits` set.** `{style:"currency",currency:"INR",
    maximumFractionDigits:0}` raises `RangeError`, while adding
    `minimumFractionDigits:0` works. `aagaam.in` hits this on its homepage, and
    Next.js renders "Application error: a client-side exception has occurred" —
    not a webOS or packaging fault.

## Verified results

Evidence is the dev config server's request log, timestamps in UTC.

| # | Check | Result | Evidence |
|---:|---|---|---|
| 1 | IPK packages without error | **PASS** | `ares-package` exit 0 |
| 2 | Device configured via Developer Mode | **PASS** | `ares-novacom --run "echo"` → `CONNECTED_prisoner` |
| 3 | IPK installs on TV | **PASS** | `ares-install` → `Success` |
| 4 | App launches | **PASS** | `ares-launch -r` lists `com.example.phase0` |
| 5 | Launcher fetches config over the LAN | **PASS** | `16:08:31.621 GET /config.json 200` |
| 6 | Launcher navigates to the configured URL | **PASS** | `16:08:31.713 GET /probe.html?site=a 200`, and the page was displayed on the TV showing the host and path |
| 7 | Config change moves the installed app, no rebuild | **PASS** | config edited to `site=b` only → `16:12:59.822 GET /probe.html?site=b 200` |
| 8 | No stale cache defeats the config change | **PASS** | the `site=b` value appeared on the first relaunch after the edit |
| 9 | Invalid config does not navigate | **PASS** | `allowedHosts` set to `example.com` → `16:15:15.217 GET /config.json 200`, **no** `probe.html` request |
| 10 | Dev config server serves JSON with CORS | **PASS** | `200` + `access-control-allow-origin: *` |
| 11 | Dev config server blocks path traversal | **PASS** | `400` raw, `404` encoded |

Latency from config fetch to navigation: **92 ms** and **35 ms** on the two
runs.

## Not verified

These stay open. None blocks Phase 1.

- **Error screen rendering.** The fail-closed behaviour is proven (no
  navigation), but the on-screen text and the focused Retry button were never
  observed.
- **Production HTTPS path.** All device tests used a dev build with
  `ALLOW_HTTP = true` over plain HTTP. HTTPS, TLS validation, and mixed-content
  behaviour on this engine are untested.
- **Cross-domain change.** A single PC is a single hostname; the tests changed
  the path, not the domain.
- **Magic Remote interaction.** The probe page has no focusable elements, so
  remote navigation, focus ring, and Back behaviour are untested.
- **CORS necessity.** The server always sends `Access-Control-Allow-Origin: *`.
  Whether the app needs it was never isolated.
- **Runtime logs.** No working log channel was found on this firmware.
- **Config payload signing.** Not designed yet.
- **Launcher unit tests.** The validation logic is inline in HTML with no
  automated coverage.

## Local configuration service

```
node scripts/dev-config-server.mjs    # 0.0.0.0:8899, serves docs/phase0-fixtures
```

Dev build recipe (rebuilds the IPK that points at the LAN endpoint):

```powershell
Copy-Item webos\hosted-launcher-template .phase0\dev-build -Recurse -Force
$p = '.phase0\dev-build\index.html'; $c = Get-Content $p -Raw
$c = $c -replace 'https://REPLACE-ME.example/config.json','http://192.168.81.100:8899/config.json'
$c = $c -replace 'var ALLOW_HTTP = false','var ALLOW_HTTP = true'
Set-Content $p $c -NoNewline -Encoding UTF8
ares-package .phase0\dev-build -o .phase0\dist-dev
```

Deploy:

```powershell
ares-install -r com.example.phase0 -d tv
ares-install .phase0\dist-dev\com.example.phase0_0.0.1_all.ipk -d tv
ares-launch com.example.phase0 -d tv
```

## What is baked into the IPK

| Value | Changeable without rebuild? | Why |
|---|---|---|
| Config service hostname | No | constant in `index.html` |
| Project public key | No | constant in `index.html` |
| App ID | No | `appinfo.json` |
| Title / icon / version | No | `appinfo.json` |
| Website URL | **Yes** | read from config at launch |

## Blockers

None.

## Conclusion

The product's central assumption holds on the target hardware: a packaged
hosted launcher directory-installs on the LG 32LQ643BPTA, fetches its
destination from a control endpoint at launch, navigates to it, and follows a
later server-side change without rebuilding or reinstalling the IPK. Invalid
configuration fails closed.

Phase 1 may begin. The untested items above should be scheduled, not forgotten:
the error screen and the HTTPS path are the two that could still embarrass the
product.

One correction outranks the rest: this is a **2022 webOS TV Lite device**, not
the 2024 full-webOS TV the roadmap assumed. The launcher proof stands, but no
claim about site compatibility, minimum webOS version, or performance should be
made until it is re-tested against that reduced engine.
