# Companion Chat pilot load validation

`companion-chat.k6.js` is an authorized **staging-only** release test. It creates 1,000 active 48-hour sessions plus isolated already-expired probe sessions, drives 100 requests/second for 15 minutes, then a 300 requests/second one-minute cached-scan burst. Sustained traffic mixes cached scans with an 80% hot-exhibit skew, online Q&A, shuffled offline replay, production state reads/writes after expiry, and mandatory Bedrock throttle injection.

Passing the local contract tests only validates the runner and capacity policy. Requirement 9.3 remains incomplete until the full run succeeds against production-like staging and its raw artifacts are independently authorized and retained.

## Required staging contract

All load adapters must be isolated to staging and protected by an ephemeral `LOAD_AUTH_TOKEN` bound to `RUN_ID` and the exact target origin:

- `POST /load-test/sessions` accepts `{ cohort, state: "ACTIVE" | "EXPIRED", lifetimeHours }` and returns `{ sessionId, locator, expiresAt }`. `EXPIRED` creates an already-expired session but does not replace authorization checks in production handlers.
- `GET /load-test/expectations?contentVersion=...` returns the approved exhibit IDs, wrapper IDs, and exact factual fragment records for each supplied opaque code.
- `GET /e/:opaqueExhibitCode` returns a stable ETag, honors `If-None-Match` with `304`, is available offline through the production Service Worker after warming, and exposes `data-companion-cache-ready="true"` only when the cached route and local IndexedDB state are interaction-ready.
- `POST /chat` uses the production orchestrator. A throttle-injected response must retain exact approved provenance and return `X-Companion-Fallback: deterministic-approved`.
- `POST /events/synchronize` uses production event ingestion and returns ordered synchronized IDs plus canonical `sessionId`, `contentVersion`, `lastSynchronizedEventId`, and `appliedEventIds`.
- `GET /session/state?locator=...` uses the production authorization path. Both it and `POST /events/synchronize` must reject expired locators without state bytes.

Fault injection (`X-Load-Fault-Bedrock: THROTTLED`) must be enabled only in isolated staging. Never point this script at production.

## Run

Install k6 separately, provision at least the controls in `pilot-capacity.json`, issue a unique authorized run ID, and run:

```sh
BASE_URL=https://authorized-staging.example \
LOAD_AUTH_TOKEN=<ephemeral-secret-bound-to-target-and-run> \
RUN_ID=wave6_20260828_release_0001 \
CONTENT_VERSION=<active-version> \
EXHIBIT_CODES=<opaque-code-1>,<opaque-code-2> \
ENABLE_FAULT_INJECTION=true \
k6 run load/companion-chat.k6.js
```

The run fails if any required operation has zero passing samples, including cache validation, exact approved provenance, deterministic fallback, canonical one-visit/idempotent replay reconciliation, or expired read/write rejection. It also fails on dropped iterations, unexpected HTTP results, unsupported factual output, state leakage, ordering/reconciliation errors, fallback errors, static/cached p95 at or above 2 seconds, or online-chat p95 at or above 5 seconds.

Run the mobile browser cache profile with the same authorization and run ID, then derive the evidence JSON directly from both raw artifacts:

```sh
BASE_URL=https://authorized-staging.example \
LOAD_AUTH_TOKEN=<same-ephemeral-secret> \
RUN_ID=wave6_20260828_release_0001 \
EXHIBIT_CODES=<opaque-code-1>,<opaque-code-2> \
npm run load:cache-profile

npm run load:assemble-evidence
```

The cache profiler warms the production route and Service Worker, switches Chromium and WebKit mobile contexts offline, requires the route/local-state readiness marker, gathers at least 20 navigation-to-interactive samples per engine, and writes their aggregate p95. The assembler hashes both immutable raw summaries and derives every envelope, p95, sample-count, and correctness field rather than accepting manually merged values.

## Evidence binding

`load/results/pilot-summary.json` is ephemeral local output and is ignored by source control. Upload the immutable raw k6 summary to the approved evidence store. HTTP k6 timing does not cover browser-local Cache Storage/IndexedDB, so run the representative mobile-browser cache profile separately and upload that raw summary too.

A release evidence assembler must calculate SHA-256 digests for both raw artifacts, populate every finite measurement and positive sample count in `PilotLoadEvidence`, and obtain an independently issued `PilotLoadEvidenceAuthorization` binding the run ID, exact HTTPS staging origin, both digests, and authorization window. `evaluatePilotLoadEvidence` rejects malformed, local, unbound, digest-mismatched, zero-sample, out-of-window, or threshold-failing evidence. This binding validates consistency; the authorization issuer remains responsible for verifying the staging target and retained artifacts.
