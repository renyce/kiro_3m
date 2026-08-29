# Implementation Plan: Companion Chat

## Overview

Implement Companion Chat in seven dependency-ordered execution waves after the completed shared-contract baseline. Leaf tasks within the same wave have no dependency on one another and own separate files or modules, so they can run in parallel. Later waves integrate only artifacts completed in earlier waves.

## Tasks

- [x] 1. Completed baseline — shared Companion Chat contracts
  - [x] 1.1 Implement TypeScript schemas for locale-keyed exhibit bundles, facts, behavioral questions, wrappers, and structured chat responses
    - Use the existing `packages/contracts/src/companion-chat.ts` schemas and exports as the contract foundation for all later waves; do not recreate these types in downstream packages.
    - _Requirements: 2.1–2.4, 3.7, 4.1–4.5, 9.4_

- [x] 2. Execution Wave 0 — independent domain foundations
  - **Wave dependency:** Completed task 1.1 only. Tasks 2.1–2.6 are mutually independent and must use separate contract, fixture, localization, session, browser-storage, and observability files.
  - [x] 2.1 Complete schema-version compatibility checks and immutable content identifiers
    - Extend the existing contract versioning module and its focused tests; preserve the schemas exported by task 1.1.
    - **Depends on:** 1.1
    - _Requirements: 2.2, 3.7, 8.4, 9.4_
  - [x] 2.2 Build synthetic English pilot exhibit, wrapper, source, question, option, and manifest fixtures
    - Keep synthetic placeholder animals and citations isolated in fixture files until park-curated content is available.
    - **Depends on:** 1.1
    - _Requirements: 2.1–2.4, 3.1–3.4, 4.1–4.5, 5.1–5.3, 6.2–6.4, 8.1–8.3, 9.4_
  - [x] 2.3 Implement English locale-key resolution, missing-key validation, and fail-closed factual locale handling
    - Add a dedicated localization module that prohibits cross-locale fallback for factual fragments.
    - **Depends on:** 1.1
    - _Requirements: 3.1, 5.1–5.3, 8.1, 9.4_
  - [x] 2.4 Implement anonymous signed-session persistence with immutable server-calculated 48-hour expiry
    - Create the session domain, DynamoDB repository boundary, and signed locator logic without adding consent, OAuth, or route behavior yet.
    - **Depends on:** 1.1
    - _Requirements: 1.6–1.9, 7.1, 7.4_
  - [x] 2.5 Implement IndexedDB stores for one current answer per exhibit and an idempotent event outbox
    - Define answer keys, UUIDv7 event records, ordering fields, and schema/content-version metadata in an offline-storage module.
    - **Depends on:** 1.1
    - _Requirements: 4.4, 4.6, 8.2, 8.4_
  - [x] 2.6 Implement privacy-safe logging and analytics redaction primitives
    - Create reusable serializers that exclude raw prompts, OAuth data, and unnecessary answer labels while retaining request/session surrogates.
    - **Depends on:** 1.1
    - _Requirements: 3.8, 7.2, 7.5_

- [x] 3. Execution Wave 1 — validation and core service modules
  - **Wave dependency:** All Wave 0 tasks complete. Tasks 3.1–3.7 operate in separate publication, consent, expiry-middleware, routing, safety, retrieval, and metrics modules.
  - [x] 3.1 Implement curator publication validation
    - Validate provenance, approval state, unique and linked identifiers, first-person meaning, family safety, complete option mappings, locale completeness, and immutable output versions.
    - **Depends on:** 2.1, 2.2, 2.3
    - _Requirements: 2.2–2.4, 3.7, 4.1–4.5, 5.3, 6.2–6.4, 9.4_
  - [x] 3.2 Implement profiling disclosure, consent, and browse-only service paths
    - Persist consent state and gate profile signals and Spirit Animal output while leaving approved-fact browsing available.
    - **Depends on:** 2.4, 2.6
    - _Requirements: 1.4, 1.5, 7.1_
  - [x] 3.3 Enforce server-side expiry on every API state read and mutation
    - Add shared API authorization middleware using server time so pending DynamoDB TTL deletion cannot extend access.
    - **Depends on:** 2.4
    - _Requirements: 1.6, 7.4_
  - [x] 3.4 Implement opaque exhibit-code resolution against an active manifest
    - Create the routing repository and resolver that binds the session and all retrieval to one exhibit and content version.
    - **Depends on:** 2.1, 2.2
    - _Requirements: 1.2, 1.3, 2.3, 3.1_
  - [x] 3.5 Implement question normalization, input limits, family-safety classification, intent classification, and approved redirects
    - Keep deterministic boundaries and immediate park-safety routing in a dedicated chat-safety module.
    - **Depends on:** 2.3, 2.6
    - _Requirements: 3.1, 6.1–6.4_
  - [x] 3.6 Implement exhibit-scoped lexical and embedding candidate retrieval
    - Search only approved records for the resolved exhibit, content version, and locale; support configurable direct and closest thresholds.
    - **Depends on:** 2.2, 2.3
    - _Requirements: 3.1–3.4, 3.6_
  - [x] 3.7 Instrument redacted correctness, fallback, quota, latency, cache, sync, and expiry metrics
    - Build metric emitters on the redaction primitives without adding raw question or OAuth fields.
    - **Depends on:** 2.6
    - _Requirements: 3.3–3.8, 6.1, 7.4, 9.3_

- [x] 4. Execution Wave 2 — deployable adapters and delivery paths
  - **Wave dependency:** All Wave 1 tasks complete. Tasks 4.1–4.6 own distinct routing-policy, publication-output, OAuth, Bedrock-adapter, fallback-ranking, and service-worker files.
  - [x] 4.1 Reject unknown, retired, cross-version, and unapproved exhibit routes without substitution
    - Add resolver policy and automated route tests, including one-visit-per-session behavior for valid revisits.
    - **Depends on:** 3.1, 3.4
    - _Requirements: 1.2, 1.3, 2.3, 3.1, 4.6_
  - [x] 4.2 Publish immutable English bundles and integrity manifests for S3 and CloudFront
    - Implement hashed outputs, active-manifest updates, and cache-invalidation artifacts using only publication-validated content.
    - **Depends on:** 3.1
    - _Requirements: 2.1–2.3, 3.1, 3.7, 8.1, 9.4_
  - [x] 4.3 Implement Instagram capability flags, OAuth feasibility adapter, minimum-scope token handling, and immediate guest fallback
    - Keep provider tokens server-side and preserve the existing guest session on ineligible, denied, unavailable, or failed OAuth paths.
    - **Depends on:** 3.2, 3.3
    - _Requirements: 1.1, 1.8, 7.2, 7.3_
  - [x] 4.4 Implement the Bedrock structured-label and candidate-ID reranking adapter
    - Accept only safety/intent labels and approved candidate IDs; reject model prose and IDs outside the supplied exhibit-scoped candidates.
    - **Depends on:** 3.5, 3.6, 3.7
    - _Requirements: 3.1, 3.2, 3.5, 6.1_
  - [x] 4.5 Implement Bedrock circuit breaking and deterministic curated fallback ranking
    - Bypass failing or throttled model calls and rank only approved in-scope records or return verified-unavailable.
    - **Depends on:** 3.5, 3.6, 3.7
    - _Requirements: 3.4, 3.6, 6.1_
  - [x] 4.6 Cache the React app shell, active manifest, pilot bundles, and reviewed safe wrappers after online entry
    - Implement versioned service-worker cache population and eviction without adding voice, camera, installation, or social-login prerequisites.
    - **Depends on:** 2.2, 2.3
    - _Requirements: 1.1, 8.1, 9.2, 9.4, 9.5_

- [x] 5. Execution Wave 3 — service orchestration and initial UI
  - **Wave dependency:** All Wave 2 tasks complete. Tasks 5.1–5.5 are isolated to session-linking, entry-recovery UI, chat orchestration, exhibit UI, and first-load UI modules.
  - [x] 5.1 Reuse active browser sessions and atomically link eligible Instagram access
    - Preserve session ID, consent, visits, answers, trail, creation time, and expiry during linking; add transaction and rollback tests.
    - **Depends on:** 3.2, 3.3, 4.3
    - _Requirements: 1.7, 1.8, 7.2–7.4_
  - [x] 5.2 Handle cleared, unavailable, and private browser storage without fingerprinting
    - Implement entry recovery that explains the restoration limitation and allows a new guest session with no social-login dependency.
    - **Depends on:** 3.2, 3.3, 4.6
    - _Requirements: 1.9, 7.3_
  - [x] 5.3 Implement deterministic chat assembly and the fail-closed provenance gate
    - Orchestrate scoped retrieval, Bedrock/fallback selection, exact approved variants, reviewed wrappers, and direct/closest/unavailable/safety responses.
    - **Depends on:** 3.1, 3.4, 4.1, 4.2, 4.4, 4.5
    - _Requirements: 2.2–2.4, 3.2–3.7, 5.1–5.3, 6.1–6.4_
  - [x] 5.4 Build the initial React exhibit experience
    - Render the lead learning fact, exactly one active behavioral question, saved answer state, and text-only free-form Q&A from structured contracts.
    - **Depends on:** 3.2, 3.3, 4.1, 4.2, 4.6
    - _Requirements: 1.1, 2.1–2.4, 4.1, 4.2, 4.6, 5.1, 9.4_
  - [x] 5.5 Display a truthful first-load offline limitation
    - Add a dedicated uncached-offline route state instead of rendering an incomplete exhibit experience.
    - **Depends on:** 4.6
    - _Requirements: 8.5_

- [x] 6. Execution Wave 4 — behavior, events, offline sync, and evaluation
  - **Wave dependency:** All Wave 3 tasks complete. Tasks 6.1–6.5 own separate depth-mode, event-ingestion, sync-engine, evaluation-harness, and forbidden-capability test files.
  - [x] 6.1 Implement GENERAL and opt-in ENTHUSIAST approved variants without inference
    - Add explicit depth selection and approved plain-language term handling; do not infer age, reading level, protected characteristics, or sensitive traits.
    - **Depends on:** 5.3, 5.4
    - _Requirements: 2.4, 5.1–5.4, 6.4_
  - [x] 6.2 Implement idempotent exhibit-visit, answer-set, and accepted-follow-up events
    - Add event ingestion and client emitters; send approved option and mapping IDs, retain one current answer per exhibit, recompute idempotently, and omit unnecessary raw text.
    - **Depends on:** 2.5, 3.3, 5.1, 5.4
    - _Requirements: 1.2, 3.8, 4.3, 4.4, 4.6, 7.5_
  - [x] 6.3 Implement offline curated lookup and ordered idempotent synchronization
    - Use cached approved content for deterministic lookup, replay queued events in occurrence order, reconcile canonical state, reject incompatible versions, and reject expired sessions.
    - **Depends on:** 2.5, 3.3, 3.6, 4.5, 4.6, 5.1
    - _Requirements: 3.6, 4.4, 4.6, 7.4, 8.2–8.4_
  - [x] 6.4 Create curator-labeled retrieval evaluations and calibrate direct and closest thresholds
    - Build an automated evaluation harness for direct, closest, unavailable, and safety outcomes with unsupported factual output targeted at zero.
    - **Depends on:** 5.3
    - _Requirements: 3.2–3.4, 3.6, 3.7, 6.1–6.4_
  - [x] 6.5 Add automated guards for optional capabilities and excluded runtime dependencies
    - Verify through dependency/configuration and journey tests that voice, Polly, camera permission, PWA installation, and social login do not block Companion Chat.
    - **Depends on:** 4.3, 5.4, 5.5
    - _Requirements: 1.1, 5.4, 7.3, 9.2, 9.5_

- [x] 7. Execution Wave 5 — integrated failure handling and resilience tests
  - **Wave dependency:** All Wave 4 tasks complete. Tasks 7.1–7.3 separately own UI state integration, adversarial integration tests, and expiry/lifecycle tests and configuration.
  - [x] 7.1 Integrate content-unavailable, closest-answer, safety, throttling, expiry, synchronization, and retry states
    - Wire service outcomes into truthful React status regions without exposing unapproved text or stale profile data.
    - **Depends on:** 5.1–5.5, 6.1–6.3
    - _Requirements: 1.3, 2.3, 3.3, 3.4, 6.1, 6.2, 7.3, 7.4, 8.3, 8.5, 9.3_
  - [x] 7.2 Add adversarial factuality and resilience integration tests
    - Exercise prompt injection, unsafe input, retired content, wrong exhibit, cross-version data, stale cache, unsupported facts, and Bedrock failure paths.
    - **Depends on:** 4.1, 5.3, 6.3, 6.4
    - _Requirements: 1.3, 2.3, 3.3–3.7, 6.1–6.4, 8.3, 8.4_
  - [x] 7.3 Validate exact 48-hour access cutoff and cleanup lifecycle behavior
    - Add boundary-clock tests for every state read/write and offline replay plus lifecycle configuration checks proving physical deletion cannot extend access.
    - **Depends on:** 3.3, 5.1, 6.2, 6.3
    - _Requirements: 1.6, 7.4, 8.4_

- [ ] 8. Execution Wave 6 — final accessibility and capacity validation
  - **Wave dependency:** All Wave 5 tasks complete. Tasks 8.1 and 8.2 are independent: one owns accessibility code/tests and the other owns load tooling and capacity configuration.
  - [x] 8.1 Implement and automatically verify WCAG 2.2 AA interactions and announcements on supported mobile browsers
    - Cover semantic structure, keyboard access, focus order, contrast, text scaling, status announcements, reduced motion, and 44x44 CSS-pixel touch targets across normal and failure states.
    - **Automated evidence:** 14 mounted React Playwright/axe checks pass across the Android Chromium and iOS WebKit engine matrix, including real handlers, state-driven announcements, broad reflow/target checks, and exact-expiry focus. Physical-device TalkBack and VoiceOver speech remain a release-signoff gate and are not claimed by engine automation.
    - **Depends on:** 7.1
    - _Requirements: 9.1_
  - [~] 8.2 Load test the pilot envelope and tune quotas, caching, and concurrency
    - Automate 1,000 active sessions, 100 requests/second sustained, and 300 requests/second burst across scans, Q&A, hot exhibits, and offline replay; assert correctness plus p95 static/cached under 2 seconds and online Q&A under 5 seconds.
    - **Status:** Executable k6 tooling, capacity floors, and strict evidence evaluation are implemented and contract-tested. Completion is blocked on an authorized production-like staging URL, credentials, adapters/infrastructure, and measured k6 output; local evidence is explicitly rejected.
    - **Depends on:** 6.2, 6.3, 7.2, 7.3
    - _Requirements: 3.6, 7.4, 8.4, 9.3_

## Notes

- The plan contains 35 leaf tasks: completed task 1.1 plus 34 incomplete tasks preserving the substantive work from the previous plan.
- Tasks in a wave may run concurrently only when each task writes to its stated module ownership; shared integration files are intentionally deferred to later waves.
- Requirements 1.1 through 9.5 are covered by granular task references.
- The design defines no Correctness Properties section, so this plan uses focused unit, integration, accessibility, resilience, boundary, and load tests rather than property-test tasks.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5", "2.6"] },
    { "id": 1, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7"] },
    { "id": 2, "tasks": ["4.1", "4.2", "4.3", "4.4", "4.5", "4.6"] },
    { "id": 3, "tasks": ["5.1", "5.2", "5.3", "5.4", "5.5"] },
    { "id": 4, "tasks": ["6.1", "6.2", "6.3", "6.4", "6.5"] },
    { "id": 5, "tasks": ["7.1", "7.2", "7.3"] },
    { "id": 6, "tasks": ["8.1", "8.2"] }
  ]
}
```
