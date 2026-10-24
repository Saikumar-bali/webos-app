# ADR-001 — No URL policy

Status: **accepted** (2026-10-24)
Supersedes: roadmap §11.3 and §15.1, where they restrict which URLs are allowed.

## Context

The roadmap specifies domain allowlists, ownership verification (TXT/CNAME),
an HTTPS-only rule, and an SSRF-hardened checker that fetches every submitted
URL. The product owner rejected all of it: any user may point an app at any
website, including their own site, with no verification step.

## Decision

1. **Any http or https URL is accepted.** Any host, any port, any path. No
   allowlist, no blocklist, no ownership verification, no scheme rule beyond
   http/https — which is not a policy but a statement about what the TV's web
   engine can load at all.
2. **The server never fetches a user-submitted URL** in the MVP. This is what
   makes (1) safe: with no outbound request, there is no SSRF surface to guard.
   No preflight fetch, no reachability probe, no favicon fetch, no screenshot.
3. **Compatibility reporting is limited to what can be judged from the string
   itself** plus explicit `UNVERIFIED` for anything that needs the site's
   runtime behaviour.

## Consequences

- `packages/url-policy` does not exist. Nothing in the repo normalises,
  classifies, or gate-keeps hosts.
- Users can submit `http://` sites and LAN addresses. On the TV this is fine;
  the app runs on the same network.
- The launcher accepts any http(s) destination from its config endpoint. The
  config endpoint itself is the only authority, so it must be trustworthy and
  HTTPS in production.
- If a reachability or compatibility check is ever added, it reintroduces the
  SSRF threat and **must** bring loopback/private-range/metadata blocking,
  DNS-rebinding-safe connection handling, redirect revalidation, and timeouts.
  That is a new ADR, not a quiet edit.

## Alternatives rejected

- **Allowlist per project** — rejected: blocks the owner's own sites and adds a
  verification flow nobody asked for.
- **Fetch with SSRF guards, no allowlist** — rejected for the MVP: more code and
  more attack surface for a report users can get from the TV in ten seconds.
