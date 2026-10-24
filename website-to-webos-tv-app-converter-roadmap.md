# Website-to-LG webOS TV App Converter — End-to-End Product & Engineering Roadmap

**Document type:** Product requirements, architecture, security plan, delivery roadmap, and acceptance checklist  
**Status:** Proposed implementation baseline  
**Last researched:** 24 October 2026  
**Target platform:** LG webOS TV; first physical validation target is an LG 32LQ643BPTA (2024 model)  
**Primary operator environment:** Windows 11, Node.js 24.x, 8 GB RAM  
**Implementation preference:** Open-source-first, CLI-first, low resource usage, no paid dependency required for local development

> **Core product decision:** Build a web dashboard plus a local Windows agent. Generate a small hosted webOS app (`.ipk`) that loads a website hosted remotely. The IPK is installed once; website pages and APIs can change on the server. For domain changes without rebuilding the IPK, the wrapper must load the current approved website URL from a stable configuration service rather than embedding the customer URL directly in `index.html`.

---

## 1. Executive Summary

The product lets a user enter a website URL, configure an app name and icon, generate an LG webOS TV application package (`.ipk`), download it, and optionally install and launch it on a TV reachable on the same local network through the official webOS CLI.

It is not a universal web-browser emulator. A successful package build proves that the wrapper can be packaged; it does **not** prove that every website works correctly on a television. Sites that depend on unsupported browser APIs, mouse-hover interactions, mobile-only assumptions, browser extensions, DRM or protected media, aggressive anti-bot systems, pop-up flows, or incompatible authentication can fail or provide a poor TV experience.

The product has five major pieces:

1. **Dashboard:** create projects, configure a website, choose app metadata, run checks, build, download, and manage supported TVs.
2. **API/control plane:** authenticated projects, URL configuration, build records, compatibility results, artifact metadata, agent pairing, and audit events.
3. **Build engine:** create a trusted webOS hosted-app template, validate metadata, invoke the official webOS CLI, package an IPK, and compute an artifact hash.
4. **Local agent:** a Windows CLI/tray process that connects outbound to the API, keeps TV credentials local, and runs a small allowlisted set of webOS CLI commands after explicit user approval.
5. **Hosted launcher:** a tiny local webOS app whose launch page contacts a stable configuration endpoint, receives the project's currently approved URL, validates the response, and navigates to the remote site.

The first release should prioritize a reliable vertical slice over many features: **one URL → one valid IPK → install on the real TV → launch the site → change the configured domain without rebuilding the IPK**.

## 2. Product Goals and Non-Goals

### 2.1 Goals

- Convert a website URL into a valid webOS TV IPK using LG's maintained webOS CLI.
- Support download of the IPK from the dashboard.
- Support direct installation and launch through a local agent on the user's machine.
- Let a user change the configured website domain without rebuilding the IPK when using the managed/configurable launcher mode.
- Keep LG Developer Mode credentials, device passphrases, and local TV access details on the user's machine.
- Provide a clear compatibility report with `PASS`, `WARNING`, `UNVERIFIED`, or `BLOCKED` results.
- Support website updates and API changes without updating the IPK when the IPK only points to the remote site/configuration service.
- Keep dependencies replaceable and document licenses/notices.
- Test against a real LG webOS TV early, not only a browser or simulator.

### 2.2 Non-goals for the MVP

- Guaranteeing that literally every website is compatible with every webOS TV model.
- Bypassing paywalls, DRM, authentication, anti-bot systems, or website access controls.
- Automatically rewriting arbitrary websites into a fully TV-native interface.
- Storing or proxying arbitrary website credentials on the platform server.
- Running submitted website JavaScript on the API server.
- Installing applications remotely over the public internet without a local agent or an explicitly configured private network path.
- Promising distribution through the LG Content Store. Store publication is a separate LG approval process; private Developer Mode installation is a development/testing flow.
- An offline website bundle in the MVP. Offline bundles would behave differently and may require new IPKs when bundled content changes.

## 3. Important Platform Facts and Design Consequences

LG documents two main web app types: packaged/basic apps and hosted web apps. A packaged app includes its resources in the IPK, so packaged resource changes require a new package. A hosted app contains a local wrapper and loads the actual web content remotely, which allows remote content to be updated without pushing a new IPK. See [LG: Web App Types](https://webostv.developer.lge.com/develop/getting-started/web-app-types).

The official `appinfo.json` identifies the app and its launch point; its `main` property points to a local HTML file in the package. See [LG: appinfo.json](https://webostv.developer.lge.com/develop/references/appinfo-json).

The maintained CLI is [`@webos-tools/cli`](https://github.com/webos-tools/cli). LG states that the PC and TV need network access to the same LAN for the Developer Mode installation workflow. See [LG: Developer Mode App](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app).

### 3.1 Domain-change behavior must be explicit

| Scenario | New IPK required? | Why |
|---|---:|---|
| Change pages, CSS, frontend, or website API implementation on the same remote site | No | The actual application content is hosted remotely. |
| Change a website's own API base URL in that website's code | Usually no | Deploy the updated website and confirm the TV supports it. |
| Change the customer domain while using the **configurable launcher** | No | The launcher reads the current approved URL from the stable configuration service. |
| Change the customer domain when the URL is embedded directly in `index.html` | Yes | The package itself contains the old redirect target. |
| Change app ID, title/icon stored in the IPK, packaged local assets, or wrapper implementation | Usually yes | Those are packaged resources/metadata. |
| Change the platform's own configuration-service origin embedded in the IPK | Yes, unless a separately designed stable indirection remains available | The launcher still needs a reachable trusted source for its current URL. |
| Add offline cached site resources to the IPK | Yes when bundled resources change | This moves away from the hosted-content model. |

**Required design:** Keep the wrapper's configuration-service origin stable and separate from the customer's website domain. On launch, the wrapper asks that service for the project's current URL and then navigates to it. Do not simply place a customer-provided URL into an unchecked redirect page and call the result a managed, changeable-domain system.

A managed configuration service becomes a critical dependency. Use HTTPS, authenticated project ownership, strict URL policy, controlled configuration changes, audit history, and a safe error page if the configuration cannot be loaded. Never silently redirect to an unverified domain.

## 4. Target Users and Primary User Journeys

### 4.1 Primary user

A website owner or developer who wants a launcher for their existing site on an LG webOS TV without writing a full TV app from scratch.

### 4.2 Journey A — Create and download an IPK

1. User signs in to the dashboard.
2. User creates a project and enters a website URL.
3. Dashboard validates basic syntax and asks for confirmation that the user owns or is authorized to use the site.
4. User enters app title, unique app ID, icon, and optional landing path.
5. Server runs safe URL checks and generates a compatibility report.
6. User reviews warnings and requests a build.
7. Build engine creates the trusted wrapper, generates the IPK, computes SHA-256, and records tool/template versions.
8. User downloads the IPK and sees installation instructions.

### 4.3 Journey B — Install directly on a TV

1. User installs the local agent on a Windows machine.
2. User enables LG Developer Mode on their TV and confirms the TV and PC share the same LAN.
3. User pairs the local agent with their dashboard using a short-lived one-time code.
4. User configures the TV in the agent using the official CLI workflow.
5. Dashboard shows detected/persisted devices only to the local agent; the dashboard does not need the TV password.
6. User explicitly selects **Install** or **Install and launch**.
7. Agent validates the requested artifact and app ID, runs only approved CLI commands, and streams sanitized status updates.
8. Dashboard shows the command result, log summary, and next troubleshooting step.

### 4.4 Journey C — Change the domain without creating a new IPK

1. User opens project settings.
2. User enters the new HTTPS URL.
3. The service validates URL syntax and any configured ownership-verification rule.
4. User confirms the change; an audit record is written.
5. The existing TV wrapper fetches the latest project configuration on next launch or refresh.
6. The TV opens the new domain. No IPK rebuild is required in managed configurable mode.
7. If configuration is invalid or unreachable, the wrapper shows a clear recoverable error and does not use an untrusted fallback.

### 4.5 Journey D — Detect an incompatible website

1. User submits a site URL.
2. The system runs non-invasive reachability and response checks, with server-side request protections.
3. The dashboard reports things that can be established automatically and marks unknown browser/runtime behavior as `UNVERIFIED`.
4. The user installs the app on a real TV and follows a short test checklist.
5. User can report results such as remote navigation, login, video, or layout problems.

## 5. Scope by Release

### MVP must-have

- Dashboard: create project, edit website URL, app metadata, build history, download IPK.
- Secure API with user/project authorization.
- One trusted hosted-web-app template.
- Official webOS CLI packaging flow.
- SHA-256 and artifact metadata.
- Safe URL validation for every server-side fetch.
- Compatibility report with limitations stated clearly.
- Windows local agent with secure pairing and explicit install/launch approval.
- Real-TV proof of concept on the target LG TV.
- Unit, integration, security, and manual acceptance tests.

### Post-MVP

- More TV model/firmware profiles.
- Better diagnostics, TV key navigation helper, and guided remediation.
- Project import/export, deployment environments, and rollback to prior URL configuration.
- Multiple TVs, installation history, and per-device status.
- Optional user-defined TV landing path and approved subdomains.
- Agent tray UI and signed auto-updates.
- Optional static packaged/offline mode (separate product mode, clearly explained).
- Website-specific compatibility templates for common frameworks.

### Explicitly defer

- Arbitrary site HTML extraction or proxying as the default strategy.
- Automatic injection of scripts into third-party websites to manipulate behavior.
- Cloud-hosted TV credentials.
- “One-click support for all streaming services” claims.
- Store submission/approval automation until legal and LG requirements are separately reviewed.

## 6. Recommended Technology Stack

Use familiar TypeScript-based tooling and keep the local agent low-resource. Do not run a Docker stack on the laptop merely for convenience; Docker can be an optional deployment/test environment.

| Layer | Recommendation | Rationale |
|---|---|---|
| Monorepo | pnpm workspaces + TypeScript | Shared URL schemas and metadata contracts; dependency reuse. |
| Dashboard | React + Vite + TypeScript | Static frontend; quick local development and simple deployment. |
| API | Node.js + Fastify + TypeScript | Lightweight service with schema validation. |
| Validation | Zod or Fastify JSON Schema; choose one primary contract system | Validate request/response types and shared configuration. |
| Database | PostgreSQL | Projects, build history, agent pairings, audit events. |
| ORM/migrations | Prisma or Drizzle; choose one and commit migrations | Keep schema changes reviewable. |
| Build engine | Node.js worker using fixed CLI executable | Reproducible IPK generation and isolated workspaces. |
| TV package | Official `@webos-tools/cli` + generated `hosted_webapp` template | Use maintained official webOS tooling. |
| Local agent | Node.js + TypeScript CLI first; optional tray UI later | Small footprint and reuse the CLI environment. |
| Agent channel | Outbound authenticated WebSocket over TLS | Avoid requiring inbound ports through home routers. |
| Artifact storage | Local filesystem for development; an S3-compatible storage adapter in production | Keep MVP cheap while preserving a production migration path. |
| Logging | Structured JSON logs + request/job IDs | Diagnose builds without exposing secrets. |
| Tests | Vitest, Fastify inject tests, Playwright for dashboard, and real-TV manual tests | Layered coverage; browser automation cannot replace TV testing. |
| CI | GitHub Actions or equivalent | Lint, tests, license audit, build smoke test, dependency checks. |

### 6.1 CLI/Node compatibility caution

As checked on 24 October 2026, the `@webos-tools/cli` GitHub releases page showed v3.2.6 as latest, with a recent release note requiring Node.js `>=20`; release notes also mention Node.js 24 compatibility work. The general LG installation page still lists an older recommended Node range (14.15.1–16.20.2), which conflicts with those newer CLI release notes. See [CLI releases](https://github.com/webos-tools/cli/releases) and [LG CLI installation](https://webostv.developer.lge.com/develop/tools/cli-installation).

**Decision:** pin a specific CLI version in the build environment, validate that exact version on Windows and in CI, and record it in each build. Do not silently upgrade the CLI in production. Confirm actual `ares-generate`, `ares-package`, `ares-install`, and `ares-launch` behavior in a clean environment before implementing the production build engine.

For the current Windows machine, Node 24.x appears to be a reasonable starting point with a current CLI release, but this is not a substitute for the real smoke test below.

## 7. High-Level Architecture

```mermaid
flowchart LR
  U[User] --> D[React Dashboard]
  D --> A[Fastify API]
  A --> DB[(PostgreSQL)]
  A --> Q[Build Job Queue / DB-backed jobs]
  Q --> B[Isolated Build Worker]
  B --> CLI[Official webOS CLI]
  B --> S[Artifact Storage]
  D -->|one-time pairing code| AG[Windows Local Agent]
  AG <-->|outbound TLS WebSocket| A
  AG --> CLI2[Local webOS CLI]
  CLI2 --> TV[LG webOS TV]
  TV --> W[Packaged Launcher IPK]
  W --> CFG[Stable Configuration API]
  CFG --> URL[Current Approved Website URL]
  W --> SITE[Remote Website]
  SITE --> API[Website APIs]
```

### 7.1 Trust boundaries

- The dashboard browser is untrusted input.
- Customer URLs, titles, icons, metadata, and all uploaded files are untrusted input.
- The build worker has access to packaging tools but should not have general access to secrets or internal infrastructure.
- The local agent is privileged because it can install apps on the user's TV; pairing, authorization, and explicit approval are mandatory.
- The remote website is customer-controlled and executes in the TV app's web runtime. It must not execute on the API server.
- The stable configuration service is security-critical because it decides which URL the installed app opens.

### 7.2 Deployment topology

**Development:** dashboard/API/database/build worker run locally or in a small dev deployment; artifacts can be stored on disk. The local agent runs on Windows and uses the local webOS CLI.

**Production:** deploy dashboard and API behind HTTPS; use PostgreSQL backups, isolated build workers, durable artifact storage, structured logs, rate limits, and a monitored configuration service. The agent always initiates outbound connections; do not open the user's Windows machine to the public internet.

## 8. Suggested Monorepo Layout

```text
website-to-webos/
├─ apps/
│  ├─ dashboard/                 # React + Vite user interface
│  ├─ api/                       # Fastify API and authentication
│  ├─ build-worker/              # isolated IPK jobs
│  └─ local-agent/               # Windows CLI/tray agent
├─ packages/
│  ├─ contracts/                 # request/response schemas and shared types
│  ├─ url-policy/                # URL normalization and safety policy
│  ├─ config-protocol/           # versioned launcher configuration schema
│  ├─ build-engine/              # template rendering and CLI wrapper
│  ├─ compatibility/             # checks and report types
│  ├─ logging/                   # redaction and structured logging
│  └─ test-fixtures/             # sample site responses and fake CLI tools
├─ webos/
│  └─ hosted-launcher-template/  # trusted appinfo.json, index.html, icons
├─ prisma/ or db/
│  ├─ schema.prisma              # if Prisma is selected
│  └─ migrations/
├─ tests/
│  ├─ integration/
│  ├─ security/
│  ├─ acceptance/
│  └─ tv-manual/
├─ docs/
│  ├─ architecture.md
│  ├─ threat-model.md
│  ├─ runbooks.md
│  ├─ compatibility-matrix.md
│  └─ decisions/
├─ scripts/
├─ .github/workflows/
├─ .env.example                  # names/placeholders only, never secrets
├─ package.json
├─ pnpm-workspace.yaml
├─ README.md
├─ SECURITY.md
├─ CONTRIBUTING.md
└─ LICENSE
```

Do not generate executable build scripts from user input. Template files and packaging logic must come from trusted repository files, not arbitrary files supplied by the dashboard user.

## 9. Core Data Model

Use migrations and enforce ownership in the database/API. The following is a logical model; finalize exact fields and indexes during schema design.

### User

- `id`
- `email` or external auth subject
- `createdAt`, `updatedAt`
- account status and role

### Project

- `id`, `ownerUserId`
- `name`
- `slug` or public project identifier (not a secret)
- `appId` (unique reverse-DNS webOS app identifier)
- `appTitle`, `appVersion`, `iconAssetKey`
- `launcherMode`: `managed-config` or `fixed-url`
- `activeConfigVersionId`
- `createdAt`, `updatedAt`

### WebsiteConfigurationVersion

- `id`, `projectId`, `versionNumber`
- normalized `websiteUrl`
- verified host / ownership status if verification is used
- optional allowed hostnames and landing path
- `createdByUserId`, `createdAt`, `changeReason`
- state: `pending`, `active`, `rejected`, `rolled-back`

Never store website passwords or session cookies in this record.

### Build

- `id`, `projectId`, `requestedByUserId`
- state: `queued`, `validating`, `building`, `packaging`, `completed`, `failed`, `cancelled`
- `cliVersion`, `templateVersion`, `buildEngineVersion`
- sanitized normalized URL snapshot and config version
- `artifactKey`, `artifactFilename`, `artifactSizeBytes`, `sha256`
- compatibility report JSON and warning summary
- sanitized error code and timestamps

### Device / Agent

- `id`, `ownerUserId`, `agentId`
- `deviceLabel`, `webOS CLI profile/version`, last seen timestamp
- only non-secret device metadata needed for operations
- encrypted/revocable pairing token hash, token issue/expiry data
- device passphrase and local CLI private credentials stay on the Windows machine, not in this database

### InstallJob

- `id`, `buildId`, `deviceId`, `requestedByUserId`
- `install` or `install-and-launch`
- state, timestamps, sanitized output, return code
- explicit-consent/audit metadata

### AuditEvent

- user, project, action, object ID, time, request ID, safe metadata
- URL changes, builds, downloads, pairing/revocation, install approvals, and failed authorization attempts
- do not log cookies, authorization headers, passphrases, or complete sensitive command environments

## 10. API Contract (Initial)

Use `/api/v1` and version the launcher config endpoint separately. Validate every request body, path, query, and response. Apply authentication and resource ownership checks at every route.

| Endpoint | Purpose | Important behavior |
|---|---|---|
| `POST /api/v1/projects` | Create a project | Validate app ID, title, initial URL, ownership intent. |
| `GET /api/v1/projects` | List caller projects | Return only caller-authorized records. |
| `GET /api/v1/projects/:id` | Get project | Enforce owner/team authorization. |
| `PATCH /api/v1/projects/:id` | Edit title/metadata | Do not allow arbitrary app ID changes after a published release without an explicit migration flow. |
| `POST /api/v1/projects/:id/configurations` | Propose a new website URL | Validate, audit, and activate only after policy checks. |
| `GET /api/v1/projects/:id/configurations` | Show config history | Do not expose secrets. |
| `POST /api/v1/projects/:id/builds` | Queue a build | Use idempotency keys; rate-limit and apply quotas. |
| `GET /api/v1/builds/:buildId` | Poll build state | User/project authorization. |
| `GET /api/v1/builds/:buildId/artifact` | Download IPK | Authorization, short-lived download URL or authenticated stream, audit event. |
| `POST /api/v1/agents/pairing-codes` | Create one-time pairing code | Short expiry, one use, scoped to user and intended agent. |
| `POST /api/v1/agents/pair` | Redeem pairing code | Return short-lived credentials; never accept a pre-chosen unbounded token. |
| `POST /api/v1/agents/:id/revoke` | Revoke an agent | Invalidate future commands immediately. |
| `POST /api/v1/install-jobs` | Request install/launch | Requires a completed build, authorized device, and explicit user confirmation. |
| `GET /api/v1/launcher-config/:publicProjectKey` | Get active TV configuration | Return minimal signed/versioned config; no user profile or secret data. |
| `POST /api/v1/compatibility-checks` | Queue URL checks | Server-side fetches must use the SSRF policy. |

### 10.1 Example managed launcher configuration

This is a proposed schema, not a deployed endpoint contract:

```json
{
  "schemaVersion": 1,
  "projectKey": "public-non-secret-key",
  "configVersion": 7,
  "websiteUrl": "https://www.example.com/",
  "allowedHosts": ["www.example.com", "static.example.com"],
  "issuedAt": "2026-10-24T00:00:00Z"
}
```

The actual implementation should decide whether to sign this payload. If signatures are used, verify them in the launcher using a public key embedded in the IPK and keep the signing private key only on the server. Do not put server API keys or symmetric signing secrets in the IPK. Enforce a strict schema and URL policy even when verifying signatures.

## 11. Launcher Design: Make Domain Changes Work Without Reinstalling

### 11.1 Fixed URL vs managed-config mode

Support two clearly named modes:

- **Fixed URL:** easiest prototype; `index.html` redirects to one URL. A domain change requires a new IPK.
- **Managed configuration (recommended):** `index.html` is a stable launcher. It requests the active website URL from the control plane using a non-secret project key. An authorized user changes the project URL in the dashboard. The existing IPK follows the newly approved configuration on next launch.

Make `managed-config` the default if the user chooses changeable-domain behavior.

### 11.2 Launch flow

1. Start local `index.html`.
2. Show a small neutral loading UI and timeout timer.
3. Fetch the configuration endpoint over HTTPS with strict timeout/response-size limits.
4. Validate schema version, host, URL scheme, allowed host rules, and optional signature.
5. If valid, navigate to the configured URL.
6. If invalid/unavailable, show a simple TV-readable screen: configuration unavailable, last known version if safe, retry, and support/reference code.
7. Do not navigate to a URL supplied by query parameters, local storage, TV remote key input, or an untrusted redirect.

### 11.3 Domain-change safeguards

- Accept HTTPS only for production website URLs by default.
- Normalize IDNs and hostnames consistently.
- Reject `javascript:`, `data:`, `file:`, `ftp:`, credentials in URLs, malformed URLs, and ambiguous syntax.
- Do not allow a random URL parameter to override the configured destination.
- Optionally require TXT/CNAME verification or a challenge file before a domain becomes active, depending on product threat model.
- Record who changed the domain and when; provide rollback to the prior approved configuration.
- Use a stable service hostname under platform control. Its own domain migration must be planned before launch; changing that hostname may require a new IPK unless an indirection strategy is built and tested.
- Define caching behavior. Fetch fresh config at launch; support a short TTL only where needed. A stale cached domain should not override a newer server configuration silently.
- Decide whether one installed IPK is per project or a generic app. For the MVP, a project-specific public key in the wrapper is simpler; it is an identifier, not authorization.

### 11.4 Website behavior after navigation

Once the TV navigates to the customer website, its pages and APIs are controlled by the website owner. The platform does not automatically make the site's UI TV-friendly. Domain changes may invalidate cookies, redirect flows, OAuth callback URLs, CORS configuration, image/CDN allowlists, or API settings; these must be checked after migration.

## 12. Build Pipeline — End to End

1. **Request:** API authenticates user, authorizes project, checks quota, validates fields, and creates a build row.
2. **Normalize:** canonicalize the website URL and app metadata. Record a URL/config snapshot so the build is reproducible.
3. **Preflight:** run safe checks and generate warnings; do not claim a site is compatible solely because it returns HTTP 200.
4. **Allocate workspace:** create a unique, non-shared temporary directory with predictable permissions and a cleanup policy.
5. **Render trusted template:** write app ID, title, version, icon, and a project config key into the trusted launcher template. Do not interpolate raw user input into JavaScript or shell commands.
6. **Validate package inputs:** check `appinfo.json`, required icon files, expected `main` entry, and allowed file list.
7. **Run CLI:** invoke the pinned `ares-package` binary with a fixed executable and argument array. Do not use `shell: true` or build a shell command string.
8. **Inspect output:** enforce output size limits, confirm the output file exists, and store only expected artifact files.
9. **Hash:** compute SHA-256, file size, CLI version, template version, build-engine version, config version, and timestamps.
10. **Store artifact:** move/copy the IPK to private artifact storage; grant downloads only through an authorized API route or short-lived URL.
11. **Complete build:** transition state to `completed`, save compatibility report, and notify the UI.
12. **Cleanup:** delete temporary workspace and sensitive transient data in `finally`, including failed builds.

### 12.1 Determinism and versioning

Record all tool/template versions. Use a pinned CLI release in CI and production, commit the package-manager lockfile, and create a build manifest per artifact. If builds are not bit-for-bit reproducible, be explicit; still preserve the input snapshot and artifact hash. Never overwrite an existing completed artifact in place—each build gets its own immutable ID.

## 13. Local Agent and Direct TV Installation

### 13.1 Why the local agent exists

The cloud API usually cannot reach a TV on a private home LAN. The Windows agent is the bridge between the dashboard and local TV. It maintains an outbound authenticated connection to the control plane and uses a locally installed webOS CLI to package/install/launch commands. The initial MVP can be a terminal CLI; add a tray UI only after the workflow is reliable.

### 13.2 Agent architecture

- Commands supported: `check-environment`, `list-devices`, `install-build`, `launch-app`, `install-and-launch`, `report-version`, `disconnect`, `self-update` (only after signed-update design).
- No arbitrary shell commands from the server.
- Each job has a server-issued ID, expiry, project/build/device scope, and a one-time nonce.
- Verify that the user has explicitly approved installation or launch in the dashboard/agent UX.
- Show the target device name, app ID, build ID, and intended operation before execution.
- Local passphrases/CLI credentials remain in OS-protected local storage; logs redact them.
- The agent should reject expired, replayed, unsupported, or unauthorized commands.
- Keep agent reconnect/backoff behavior bounded; stop accepting jobs when pairing is revoked.
- Use code signing for any future auto-updater; do not build a self-updater into the MVP.

### 13.3 Local setup acceptance

On a clean Windows machine:

1. Install the supported Node.js version and the pinned official CLI.
2. Run `ares -V` and save the output in the environment report.
3. Run the official template generator and packager manually.
4. Enable Developer Mode on the LG TV using LG's documented flow.
5. Confirm TV and PC are on the same LAN.
6. Configure the TV with `ares-setup-device` following the current CLI help/documentation.
7. Install the test IPK with `ares-install` and launch it with `ares-launch`.
8. Confirm the site loads and can be navigated with the Magic Remote.
9. Repeat through the local agent, including the failure cases (TV offline, Developer Mode expired, invalid passphrase, agent disconnected).

Example starting commands (verify exact command syntax using the pinned CLI's `--help`):

```powershell
npm.cmd install -g @webos-tools/cli@3.2.6
ares -V
ares-generate -t hosted_webapp .\site-wrapper
# Edit site-wrapper\appinfo.json and the wrapper's launch page.
ares-package .\site-wrapper
ares-setup-device --list
# Configure your TV as described by the current CLI help.
ares-install -d <device-name> <path-to-ipk>
ares-launch -d <device-name> <app-id>
```

These are workflow examples, not a claim that the entire process has already been run on the target TV. The first implementation milestone is not complete until a real IPK installs and launches on physical hardware.

### 13.4 Direct install vs consumer distribution

Private installation through Developer Mode is for development and testing. If the product later claims that users can find/download the app normally through LG Apps, that requires a separate review of LG's Seller Lounge process, app requirements, assets, self-checklist, and approval. See [LG: App Approval Process](https://webostv.developer.lge.com/distribute/app-approval-process). Never represent a privately installed IPK as an officially approved Store app.

## 14. Compatibility Engine and TV UX

### 14.1 Compatibility report semantics

- `PASS`: a deterministic check passed (e.g., URL syntax or expected fields exist).
- `WARNING`: a known risk exists, such as a redirect, very large response, or site requiring login.
- `UNVERIFIED`: behavior requires testing in the actual TV web engine or by a user.
- `BLOCKED`: the requested build/check is rejected by a safety rule or fails a required hard constraint.

Do not report “webOS-compatible” based only on User-Agent detection or a successful HTTP response.

### 14.2 Preflight checks

- URL syntax, HTTPS use, DNS resolution status, and certificate/connection result.
- Redirect chain and final hostname; validate every redirect target before any server-side follow.
- HTTP status, content type, response size, timeout, and basic availability.
- Optional checks for known required login, popup, external navigation, or video behavior should be labeled heuristic, not definitive.
- Capture no page content or credentials beyond what is necessary for the test, and retain only safe summary data.
- Give a warning if the domain requires features that cannot be tested automatically.

### 14.3 Real-TV UX checklist

- First-load time and loading/error states.
- Focus visible at all times; focus order follows page structure.
- Remote directional arrows, OK/Enter, Back, and long pages behave predictably.
- No hover-only critical actions.
- Large readable text and spacing from couch distance.
- Avoid keyboard traps, small click targets, and dialogs outside the safe viewport.
- Ensure forms/login are testable using the TV keyboard/on-screen keyboard.
- Test scrollable menus, nested routes, page refresh, browser history/back, and external links.
- Test cookies, local storage, auth redirect/callback, and session expiry if login is required.
- Test video/audio only where relevant and permitted; DRM/protected playback requires separate assessment.
- Test network interruption, origin outage, config API timeout, and restart/return-to-app behavior.
- Test the target model/firmware and state precisely which combinations were actually tested.

LG documents available web APIs and engine versions by webOS version. Check [LG: Web API and Web Engine](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine); do not assume modern desktop Chrome equivalence.

## 15. Security Plan and Threat Model

Security is a release requirement, not a later enhancement. Website URL conversion and a local agent create several sensitive trust boundaries.

### 15.1 URL and SSRF protection

Any API feature that fetches the submitted URL, follows redirects, checks headers, or probes images can become an SSRF path. Apply the [OWASP SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

- Allow only explicitly supported schemes (`https` in production; local HTTP only behind a development-only flag).
- Reject credentials in URLs, unsupported schemes, malformed hosts, and invalid ports.
- Resolve DNS and reject loopback, private, link-local, multicast, unspecified, reserved, and cloud-metadata destinations for IPv4 and IPv6.
- Prevent DNS-rebinding/time-of-check/time-of-use gaps: ensure the HTTP client connects to the IP that passed validation while preserving correct TLS hostname verification/SNI.
- Do not automatically follow redirects. Re-validate each redirect destination and cap the chain.
- Re-apply policy on retries, alternate IPs, and every resource fetch initiated by the checker.
- Use strict connect/read timeouts, response-size limits, content-type checks, concurrency/rate limits, and a dedicated least-privileged worker network policy.
- Do not allow user-specified headers, arbitrary ports, proxy settings, or credentials in the MVP.
- Do not render fetched content in an internal authenticated browser or run its scripts on the server.

### 15.2 App/build security

- Use an immutable trusted template with a strict file allowlist.
- Validate app IDs and metadata; prevent path traversal in file names and artifact keys.
- Run the CLI with fixed argument arrays via process spawn; never concatenate user input into shell syntax.
- Isolate build workers and set CPU, memory, time, file count, and artifact-size limits.
- Disable unnecessary outbound networking from workers where practical.
- Keep artifacts private by default; authorize downloads every time.
- Use short-lived signed download links if storage redirects are required.
- Keep secret values out of build logs, errors, URLs, and build metadata.
- Add dependency scanning, lockfile review, license reporting, and a scheduled update process.

### 15.3 Dashboard/API security

- Use established authentication; require verification appropriate to the eventual deployment.
- Enforce per-project and per-resource ownership on every request.
- Apply rate limits to URL checks, builds, pairing, downloads, and login.
- Validate inputs and responses, set safe CORS rules, secure cookies, CSRF protection where cookie sessions are used, and correct security headers.
- Keep API secrets server-side and use a secrets manager/environment injection for deployment.
- Add audit events for URL changes, artifact downloads, agent pairing, install requests, and revocations.
- Avoid exposing internal IPs, stack traces, absolute paths, passphrases, tokens, cookies, or raw command environments in errors.

### 15.4 Local agent security

- Pair via one-time codes that expire quickly and are single-use.
- Store token hashes server-side; allow instant revocation.
- Use TLS and validate server identity.
- Use scoped short-lived agent credentials and replay-resistant job identifiers/nonces.
- Implement an allowlist of command types and arguments; do not provide remote shell access.
- Require local or dashboard confirmation for installation and launch in early releases.
- Keep TV passphrases and private keys local, with OS-protected storage where available.
- Log action metadata and sanitized results only.
- Document exactly which privileges and network access the agent requires.

### 15.5 Configuration service security

- Its output determines the website loaded by every installed wrapper associated with a project.
- Require authorization for config edits and optionally domain ownership verification.
- Make config versions immutable; use an explicit activation/rollback record.
- Sign payloads if the launcher can reliably verify the signature, and embed only a public verification key in the IPK.
- Do not trust an unsigned config merely because it came from a URL in a local file; ensure TLS and hostname validation.
- Do not accept config overrides from launch query parameters.
- Treat a configuration-service compromise as a high-severity incident.

### 15.6 Required negative security tests

- SSRF attempts to loopback, private IPv4/IPv6, link-local, metadata endpoints, and unusual encodings.
- DNS rebinding and redirect from a public host to a private IP.
- Build metadata containing shell metacharacters, path traversal, oversized strings, invalid JSON, malformed URLs, and Unicode/IDN edge cases.
- Unauthorized cross-project build/artifact/config/device access.
- Pairing code reuse, expiry, brute-force, replayed agent jobs, revoked agent, stale token.
- Artifact key guessing and expired download links.
- Log redaction verification.
- Agent receives an unknown operation, malformed args, unsupported app ID, or expired install job and rejects it.
- Configuration payload altered, wrong signature, unsupported schema, disallowed host, or redirect chain to a different domain.

## 16. Testing Strategy

### 16.1 Test layers

**Unit tests**
- URL parsing and normalization.
- IP range classification, hostname policy, redirect policy.
- App ID/title/version validation.
- Configuration schema/signature validation.
- Build state transitions and retry/idempotency handling.
- Artifact naming and SHA-256 metadata.
- Agent job validation and safe argument generation.

**API integration tests**
- Authenticated project lifecycle.
- URL update and rollback.
- Build request → queue → fake CLI → artifact record.
- Authorization on every resource endpoint.
- Pairing, expiry, revocation, and job state reporting.
- Artifact download authorization and audit records.

**Build integration tests**
- Clean workspace and template creation.
- Valid `appinfo.json`, icon, main page, and expected file list.
- Packaging success using the pinned CLI.
- CLI missing, wrong version, time-out, non-zero exit, malformed output, output file absent, disk full, and cleanup on failure.
- SHA-256 matches the downloaded artifact.

**Dashboard E2E tests**
- Create project, edit domain, build, see warnings, download IPK.
- Unauthorized user cannot access another project's resources.
- UI handles queued/running/failed/completed status and retry states.
- Agent unavailable/device unavailable messages are useful and actionable.

**Real-TV manual tests**
- Install, launch, remote navigation, app exit/back, reload, DNS/HTTPS failure, config API timeout, domain change, customer login, API update, and rollback.
- Test at least the target LG 32LQ643BPTA (2024) model; record actual webOS version/firmware in results.
- Use another webOS generation before claiming broader compatibility.

### 16.2 Test site fixtures

Maintain a small set of controlled sites that represent: static HTML, React/Vite SPA with client-side routes, server-side rendered site, login-required site, long scrolling page, site with mouse-hover-only control, site with video, expired TLS certificate fixture in a local test environment, redirecting site, unreachable site, large-response site, and site with poor remote focus behavior.

Never use unknown third-party websites for security testing without authorization. Use owned staging sites and controlled fixtures.

## 17. Phased Roadmap and Exit Criteria

Phases are ordered by dependency. Dates/durations should be estimated after Phase 0 because actual hardware/toolchain issues can change scope.

### 17.0 Indicative delivery schedule

This is a planning baseline for one primary developer using AI coding assistance, not a delivery promise. A second engineer can parallelize tests, UI, and documentation after the API contracts stabilize. Hardware/toolchain blockers may extend the schedule.

| Workstream | Indicative elapsed time | Depends on | Release gate |
|---|---:|---|---|
| Phase 0 — TV/toolchain proof | 1–3 working days | TV access, LG Developer Mode, network | Test IPK launches on physical TV; managed domain change demonstrated in prototype |
| Phase 1 — Repo and contracts | 2–4 working days | Phase 0 viable | Clean setup + lint/typecheck/tests in CI |
| Phase 2 — URL/config control plane | 4–7 working days | Phase 1 | Security tests pass; configuration changes are authorized and reversible |
| Phase 3 — Build engine/IPK download | 4–7 working days | Phases 1–2 | Valid IPK generated, downloaded, hash checked, installed on TV |
| Phase 4 — Compatibility preflight | 3–5 working days | Phases 2–3 | Honest reports and SSRF protections pass controlled fixtures |
| Phase 5 — Local agent | 5–10 working days | Stable build/artifact/API contracts | Authorized build installs/launches; secrets remain local |
| Phase 6 — TV UX/domain resilience | 3–6 working days | Phases 3–5 | Domain switch, rollback, outage, and remote-navigation tests pass |
| Phase 7 — Hardening/beta | 4–8 working days | All MVP flows | No unresolved critical/high findings; backup/restore and rollback proven |

**Indicative total:** approximately **5–9 calendar weeks** for a focused MVP depending on parallel work, TV friction, and security findings. Re-estimate after Phase 0 and after the first working build pipeline. Do not skip the physical-TV gate to hit a calendar estimate.

### 17.0.1 Milestone review rhythm

- Review scope and unresolved assumptions before each phase begins.
- Every phase ends with evidence: tests, a working demo, a decision record, or a verified blocker.
- Keep the `main` branch green; merge small pull requests rather than asking an AI agent to implement the whole roadmap in one change.
- Require the developer to inspect the diff, run the documented checks, and confirm behavior before a change is marked complete.
- If an AI coding tool is used, instruct it not to invent test results, not to mark untested flows as done, and to report blockers with reproduction steps.

### Phase 0 — Feasibility and risk burn-down

**Objective:** Prove the official webOS toolchain and the hosted wrapper on the physical TV before building the dashboard.

Tasks:
- Record exact TV model and webOS firmware/version.
- Install/pin Node and official `@webos-tools/cli`; record `ares -V`.
- Generate a hosted web app using the official template.
- Edit `appinfo.json` with a test app ID/title/version and create a simple redirect/launcher page.
- Package IPK, configure TV via Developer Mode, install, launch, and inspect logs/errors.
- Test remote navigation, connection loss, and URL/domain change manually.
- Verify that the planned configuration endpoint can be reached by the TV and that the remote target uses HTTPS.
- Record the actual command syntax and all limitations.

Deliverables:
- `docs/feasibility-report.md`
- `docs/toolchain-matrix.md`
- a known-good sample IPK (development only)
- test evidence: CLI version, TV model/firmware, screenshots/log excerpts with secrets removed

**Exit criteria:** A test IPK installs and launches on the physical TV, loads a controlled website, and a domain change through a prototype configuration service is demonstrated. If this fails, pause dashboard development and fix the platform assumption first.

### Phase 1 — Repository, contracts, and local developer experience

Tasks:
- Create the monorepo and workspace scripts.
- Add strict TypeScript, linting, formatting, test runner, lockfile, environment schema, `.gitignore`, `LICENSE`, `SECURITY.md`, and `CONTRIBUTING.md`.
- Add `docs/architecture.md`, threat model, ADRs for fixed vs managed mode, database, agent transport, and artifact storage.
- Add shared schemas for URL config, build request/result, and agent job payload.
- Add fake CLI fixtures for repeatable CI tests.

Deliverables:
- Clean install/build/test commands documented in README.
- CI required on pull requests.

**Exit criteria:** A clean clone can install dependencies, lint, typecheck, run unit tests, and build all apps without secrets or access to a TV.

### Phase 2 — Secure URL validation and configuration control plane

Tasks:
- Implement URL normalization and strict scheme/host policy.
- Implement SSRF-safe resolution/fetch policy for preflight checks.
- Implement authenticated project CRUD and domain configuration versions.
- Add domain ownership verification if chosen for launch.
- Add config activation, rollback, audit history, and public launcher-config API.
- Implement strict config schema and signature verification design if feasible for the target runtime.

Deliverables:
- Unit/integration/security tests for URL and configuration policy.
- Config API contract with documented cache/timeout/error behavior.

**Exit criteria:** Authorized users can create/update/rollback a domain; unauthorized users cannot; invalid configurations never become active; the config service returns only the minimum required data.

### Phase 3 — Build engine and downloadable IPK

Tasks:
- Implement template rendering from trusted assets.
- Validate `appinfo.json`/app ID/icon/version and generated paths.
- Invoke pinned CLI via argument arrays.
- Implement queue/status state machine, workspace isolation/cleanup, logs redaction, artifact storage, and SHA-256.
- Build history, authenticated download, and error-report UI.
- Preserve build inputs and toolchain versions in metadata.

Deliverables:
- End-to-end dashboard flow: create project → preflight → build → download.
- Test artifact installs manually on the TV.

**Exit criteria:** Repeated builds complete successfully; failures are visible and cleaned up; unauthorized artifact download is denied; downloaded hash matches build metadata.

### Phase 4 — Website preflight and honest compatibility reporting

Tasks:
- Add redirect-aware URL checks with SSRF protection.
- Add timeout, response-size, TLS, content-type, and reachability checks.
- Implement `PASS`/`WARNING`/`UNVERIFIED`/`BLOCKED` semantics.
- Design user-readable remediation messages.
- Make real-TV testing status distinct from automated preflight status.

Deliverables:
- Compatibility report page and controlled fixture suite.

**Exit criteria:** Reports never state unsupported compatibility conclusions; known dangerous URLs are blocked; redirects are validated on every hop.

### Phase 5 — Local agent and direct installation

Tasks:
- Implement agent CLI with environment check, pairing, heartbeat, and revocation.
- Use authenticated outbound TLS WebSocket transport.
- Persist only safe device metadata remotely; keep private credentials local.
- Implement allowlisted install, launch, and install-and-launch operations.
- Add explicit approval, device/build selection, job expiration, replay protection, and sanitized output.
- Test Windows process spawning, paths with spaces, process timeout, cancellation, CLI missing, TV offline, and Developer Mode expiry.

Deliverables:
- `agent login/pair`, `agent doctor`, `agent devices`, `agent install`, `agent launch`, and `agent disconnect` command set (final CLI names may change).
- Dashboard shows online agent and operation status.

**Exit criteria:** A paired agent installs and launches an authorized build on the test TV; revoked agents cannot receive jobs; the cloud never receives a TV passphrase or arbitrary shell command.

### Phase 6 — TV UX, domain migration, and resilience

Tasks:
- Verify the configurable launcher reload behavior and domain change workflow.
- Test domain switch, rollback, remote-site outage, config API outage, TLS errors, and stale cached config.
- Ensure readable loading/error screens, focus behavior, and recovery/retry.
- Validate website navigation on the actual TV.
- Document known limitations around login, video, DRM, popup flows, and older web engines.

Deliverables:
- `docs/compatibility-matrix.md`
- domain migration runbook
- TV manual test script

**Exit criteria:** The existing IPK opens a newly approved domain after configuration changes, without rebuilding/reinstalling; failures are understandable and do not silently navigate to an untrusted URL.

### Phase 7 — Hardening, observability, and beta release

Tasks:
- Run threat-model review and all negative tests.
- Enable rate limits and resource limits.
- Add health/readiness checks, structured logs, build/job metrics, alerting, and database backup/restore test.
- Audit dependency licenses and vulnerabilities.
- Add retention/deletion policies for artifacts, logs, and inactive agents.
- Build installation/uninstallation and incident-response documentation.
- Validate clean upgrade and rollback.

Deliverables:
- Security review checklist and test evidence.
- Release candidate and support runbooks.
- Known limitations page.

**Exit criteria:** No unresolved critical/high security findings; backup restore tested; CI is green; release artifact is reproducible enough to audit; installation and rollback work as documented.

### Phase 8 — Public release and ongoing maintenance

Tasks:
- Publish user docs, privacy policy, data retention statement, security contact, and support/troubleshooting guide.
- Tag a versioned release; publish checksums and dependency/license notices.
- Monitor build failures, agent connectivity, config-service availability, and TV compatibility reports.
- Define dependency updates and CVE response policy.
- Add new webOS models only after representative physical testing.

**Exit criteria:** Production SLOs/alerts and owner on-call expectations exist; support can diagnose a failed build without accessing secrets; compatibility claims match evidence.

## 18. CI/CD and Release Engineering

### Pull request pipeline

1. Install from lockfile.
2. Lint and format check.
3. Typecheck.
4. Unit tests.
5. API integration tests with ephemeral test database.
6. Security tests for URL policy/authorization.
7. Build dashboard/API/agent.
8. Build-engine smoke test using pinned CLI where the runner can support it.
9. Dependency vulnerability and license report.
10. Upload test reports; block merge on required checks.

### Release pipeline

- Build from a tagged commit.
- Use a pinned Node and CLI toolchain.
- Generate artifact manifest with app ID, app version, configuration mode, CLI version, template version, build-engine version, SHA-256, and release commit.
- Upload IPK to private artifact storage before release; do not publish private customer IPKs publicly by default.
- Verify artifact checksum after upload/download.
- Run a manual smoke test on physical TV for each material launcher/template change.
- Keep prior wrapper template and backend release for rollback.

### Secrets management

- Never commit `.env`, private keys, TV passphrases, pairing tokens, cookies, or personal website credentials.
- `.env.example` contains placeholder names only.
- Rotate/revoke tokens if logs or artifacts leak them.
- Require human approval for production deploys and template changes that affect all customer apps.

## 19. Deployment, Operations, and Cost Controls

### Development / low-cost mode

- Use free/open-source dependency choices.
- Run dashboard/API/database locally, or use a small development instance.
- Store IPKs on local disk while prototyping.
- Do not run permanent remote infrastructure until the physical-TV proof of concept works.
- Avoid running the dashboard, database, and build worker in many separate heavy containers on the 8 GB laptop. A single process stack or hosted dev database is sufficient for initial experiments.

### Production readiness

- HTTPS certificates and automatic renewal.
- PostgreSQL backup and tested restore.
- Artifact storage retention and deletion policy.
- Build queue retries, concurrency caps, max build duration, and stalled-job recovery.
- Observability for API errors, build duration/failure, queue depth, config endpoint availability, agent online time, installation success, and artifact download errors.
- Clear quota/abuse limits; each build and URL probe consumes resources.
- Separate production data from test projects and staging artifacts.

“Open-source-first” does not mean hosting, a domain, backups, or traffic must always be free. Keep infrastructure replaceable and publish a simple cost model before inviting heavy public usage.

## 20. Open-Source License and Third-Party Notice Policy

- Prefer official LG/webOS tools and permissively licensed dependencies where practical.
- Verify the exact repository license, package license, version, and transitive dependencies before using them; a GitHub project being public does not mean it is license-free.
- Maintain `THIRD_PARTY_NOTICES.md` and an automated license report.
- Preserve required copyright and license notices when copying template code or webOS libraries.
- Avoid copying example code from repositories with unclear or incompatible licensing.
- Recheck licenses at each release; retain an SBOM (software bill of materials) for release artifacts.
- Do not claim the webOS platform itself is open source merely because its CLI is public.

Relevant starting point: [webos-tools/cli](https://github.com/webos-tools/cli). Confirm the LICENSE file and package-specific notices for the exact version being shipped, especially if code is bundled into a distributed installer.

## 21. Documentation Required Before Beta

- `README.md`: what it does, prerequisites, install/dev/test commands, limitations.
- `docs/architecture.md`: components, data flows, trust boundaries.
- `docs/decisions/ADR-001-hosted-vs-packaged.md`.
- `docs/decisions/ADR-002-fixed-vs-managed-config.md`.
- `docs/decisions/ADR-003-agent-transport.md`.
- `docs/threat-model.md`.
- `docs/url-validation-policy.md`.
- `docs/agent-security.md`.
- `docs/build-reproducibility.md`.
- `docs/compatibility-matrix.md`.
- `docs/domain-migration.md`.
- `docs/tv-installation-windows.md`.
- `docs/troubleshooting.md`.
- `docs/operations-runbook.md`.
- `SECURITY.md` and a security contact process.
- `PRIVACY.md` / privacy policy appropriate to the deployed service.
- `THIRD_PARTY_NOTICES.md` and an SBOM.

## 22. Risks and Mitigations

| Risk | Impact | Mitigation / release gate |
|---|---|---|
| Hosted wrapper cannot install/launch on the target firmware | Entire product assumption fails | Phase 0 physical-TV proof before significant implementation. |
| Different webOS versions have different web engines/APIs | Some websites fail despite successful packaging | Compatibility matrix; state verified models/firmware only. |
| User changes domain and website auth/CORS breaks | The new site opens but login/API functions fail | Domain migration checklist and post-change TV smoke test. |
| Config service compromised | All project launchers could be redirected | High-severity threat model, strict access control, audit, TLS, optional signatures, rollback. |
| SSRF through URL checks/redirects | Server may access internal resources | OWASP-aligned URL and DNS policy, redirect revalidation, isolated checker. |
| Agent used to run arbitrary commands | User machine/TV compromised | Fixed operation allowlist, typed schemas, no remote shell, explicit user consent. |
| CLI behavior changes across upgrades | Builds or install fail | Pin CLI, build metadata, versioned CI matrix, controlled upgrades. |
| Developer Mode expires or TV cannot be reached | Direct install fails intermittently | Clear status/recovery steps; retain IPK-download fallback. |
| Website owner expects native-TV conversion | Product perceived as broken | Explain hosted-wrapper model and limitations before build; report warnings honestly. |
| Hosting exceeds free-tier limits | Unexpected operating cost | Local-first MVP, quotas, usage metrics, artifact retention, replaceable infrastructure. |
| Distribution requires LG approval | Consumer launch delayed | Treat Store distribution as a separate phase; review LG requirements before promising availability. |

## 23. Definition of Done for MVP

The MVP is not done merely because the dashboard looks finished or the IPK file exists. All checks below are required.

- [ ] A clean clone installs dependencies and passes CI.
- [ ] A user can create a project with a valid app ID and HTTPS URL.
- [ ] URL validation blocks dangerous schemes and server-side private-network targets.
- [ ] A build is generated using the pinned official CLI and trusted template.
- [ ] Artifact hash, size, CLI version, template version, and config version are recorded.
- [ ] Only authorized users can view/download their IPKs.
- [ ] The IPK installs and launches on the physical target LG TV.
- [ ] The TV app loads a controlled test website with readable error states.
- [ ] Remote control basics and back/scroll behavior are documented and tested.
- [ ] In managed-config mode, changing the website domain changes the destination of the existing installed app without a new IPK.
- [ ] Invalid/unapproved domain changes are rejected and the prior valid config can be restored.
- [ ] The local agent installs/launches only authorized builds on an authorized device.
- [ ] TV passphrases and private credentials never leave the local machine.
- [ ] Revoked agents and expired/replayed jobs are rejected.
- [ ] URL/SSRF, authorization, path traversal, injection, artifact access, and log-redaction tests pass.
- [ ] Build failures produce a sanitized explanation and clean their temporary workspace.
- [ ] A compatibility report distinguishes automated facts from unverified TV behavior.
- [ ] License report, third-party notices, README, troubleshooting guide, threat model, and release notes are present.
- [ ] Backup/restore and production rollback are tested before public hosted launch.

## 24. First Backlog (Recommended Implementation Order)

### Epic A — Prove hardware/toolchain

- A1. Capture exact TV firmware/model and CLI/Node versions.
- A2. Generate/package one official hosted app.
- A3. Install/launch on physical TV.
- A4. Load controlled HTTPS site and validate remote navigation.
- A5. Prototype stable configuration endpoint and change the domain without replacing the IPK.

### Epic B — Project and config API

- B1. Add auth and project ownership tests.
- B2. Add project create/read/update.
- B3. Add URL policy module and negative tests.
- B4. Add immutable URL configuration versions and rollback.
- B5. Add launcher configuration endpoint and schema validation.

### Epic C — IPK generation

- C1. Store the official hosted-app template in the repository.
- C2. Implement safe metadata rendering.
- C3. Implement pinned CLI runner and timeout handling.
- C4. Add build lifecycle state machine and cleanup.
- C5. Add private artifact storage, hash verification, and download endpoint.
- C6. Add dashboard build/history/download UI.

### Epic D — Local agent

- D1. Add pairing code lifecycle and revocation.
- D2. Add secure outbound connection.
- D3. Add `doctor` and device-list commands.
- D4. Add explicit install/launch approval flow.
- D5. Add Windows process timeout, cancellation, and redaction tests.

### Epic E — Beta hardening

- E1. Run all SSRF/security negative tests.
- E2. Run compatibility fixture suite.
- E3. Complete target TV manual suite.
- E4. Add audit logs, rate limits, health metrics, and backups.
- E5. Publish support docs, notices, SBOM, and known limitations.

## 25. Research References

All references below were checked on **24 October 2026**. Re-check them before shipping because tooling, firmware compatibility, and LG policies may change.

1. LG webOS TV Developer — [Getting Started](https://webostv.developer.lge.com/develop/getting-started)
2. LG webOS TV Developer — [Web App Types](https://webostv.developer.lge.com/develop/getting-started/web-app-types)
3. LG webOS TV Developer — [App Templates](https://webostv.developer.lge.com/develop/getting-started/app-template)
4. LG webOS TV Developer — [appinfo.json reference](https://webostv.developer.lge.com/develop/references/appinfo-json)
5. LG webOS TV Developer — [webOS CLI Installation](https://webostv.developer.lge.com/develop/tools/cli-installation)
6. webOS Tools — [CLI repository](https://github.com/webos-tools/cli)
7. webOS Tools — [CLI releases](https://github.com/webos-tools/cli/releases)
8. LG webOS TV Developer — [Developer Mode App / testing on a TV](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app)
9. LG webOS TV Developer — [Web API and Web Engine](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine)
10. LG webOS TV Developer — [App Approval Process](https://webostv.developer.lge.com/distribute/app-approval-process)
11. OWASP — [Server-Side Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)

---

## Final Recommendation

Start with **Phase 0 only**. Prove that the official hosted webOS app template can be packaged, installed, and launched on the actual LG TV. Then demonstrate the key differentiator: the same installed IPK opens a new approved domain after a config change. This is the riskiest product assumption and it should be proven before spending time building a large dashboard, account system, or local-agent interface.
