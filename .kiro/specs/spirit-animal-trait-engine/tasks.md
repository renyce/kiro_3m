# Spirit Animal Trait Engine Implementation Tasks

- [ ] 1. Implement the versioned provisional trait schema and publication validator
  - [ ] 1.1 Define the six provisional dimensions, locale-keyed neutral endpoints/descriptions, allowed evidence, global weights, and formula settings
  - [ ] 1.2 Define question-option mappings, complete animal vectors, reveal-line links, evidence provenance, and approval states
  - [ ] 1.3 Reject unsupported, incomplete, out-of-range, cross-version, and unsafe records during publication
  - [ ] 1.4 Add an adapter boundary so the park's future supplied schema can map into canonical scorer types
  - [ ] 1.5 Validate English key resolution, locale/content-version compatibility, text expansion fixtures, and no cross-locale factual fallback
  - _Requirements: 1.1–1.6, 4.2_

- [ ] 2. Build idempotent signal ingestion and current-state projection
  - [ ] 2.1 Accept unique exhibit visits, answer sets/revisions, finalized active dwell, and accepted follow-up events
  - [ ] 2.2 Deduplicate `(sessionId,eventId)` and project one visit and one current answer per exhibit
  - [ ] 2.3 Clamp dwell/follow-up data, exclude hidden/background time, and stop all profiling without consent
  - [ ] 2.4 Add conditional projection versions and retry repair after durable event acceptance
  - _Requirements: 2.1–2.6, 10.2_

- [ ] 3. Implement the pure deterministic profile accumulator
  - [ ] 3.1 Normalize explicit mappings and compute weak one-sided dwell/follow-up contributions
  - [ ] 3.2 Apply the per-dimension passive cap and preserve unknown dimensions
  - [ ] 3.3 Compute weighted values, explicit/passive weights, and explicit coverage from current state
  - [ ] 3.4 Package the scorer for identical browser and Lambda execution with stable numeric rounding
  - _Requirements: 3.1–3.6, 9.1–9.2_

- [ ] 4. Implement candidate filtering, similarity, and deterministic ties
  - [ ] 4.1 Restrict candidates to distinct visited animals with complete approved vectors and evidence
  - [ ] 4.2 Implement weighted normalized distance, total similarity, and explicit-only similarity
  - [ ] 4.3 Implement epsilon tie sets, explicit-similarity and strong-overlap tie-breaks, then session-seeded HMAC resolution
  - [ ] 4.4 Produce an expiring curator-readable audit explanation with formula and evidence IDs
  - _Requirements: 4.1–5.5, 10.4_

- [ ] 5. Implement confidence and reveal-state gating
  - [ ] 5.1 Compute `V`, `R`, `C`, `S`, `M`, and fixed-coefficient `Q` exactly as designed
  - [ ] 5.2 Enforce the 10-visit definitive minimum plus answer, dimension, coverage, and confidence gates
  - [ ] 5.3 Implement PRELIMINARY, IN_PROGRESS, and UNAVAILABLE states without forced matches
  - [ ] 5.4 Handle single-candidate, contradictory-evidence, disabled-version, and no-valid-candidate cases
  - _Requirements: 6.1–7.6, 10.3_

- [ ] 6. Implement curated reveal projection
  - [ ] 6.1 Rank strongest supported overlaps and select approved definitive or preliminary line IDs
  - [ ] 6.2 Assemble reveal text deterministically with the playful-not-scientific disclaimer
  - [ ] 6.3 Expose only the minimal `RevealProjection` contract to Memory Trail
  - [ ] 6.4 Keep profile internals hidden before reveal and absent from public assets
  - _Requirements: 3.6, 8.1–8.5, 9.5_

- [ ] 7. Implement DynamoDB persistence, expiry, and offline reconciliation
  - [ ] 7.1 Create on-demand event, projection, audit, and idempotency records partitioned by session
  - [ ] 7.2 Enforce server-side access cutoff at exactly 48 hours and configure TTL cleanup
  - [ ] 7.3 Publish immutable signed model bundles and run the shared scorer against the local outbox
  - [ ] 7.4 Compare sorted-input/output hashes, resolve server canonical state, and reject expired late replay
  - _Requirements: 9.1–9.4_

- [ ] 8. Calibrate and validate the engine before content launch
  - [ ] 8.1 Run curator-reviewed worked examples for every question option and animal vector
  - [ ] 8.2 Evaluate passive-signal sensitivity, route-order effects, missing answers, conflicting answers, ties, and candidate exclusions
  - [ ] 8.3 Verify deterministic parity across browser and Lambda runtimes and across event replay orders
  - [ ] 8.4 Load validate p95 projection under 500 ms at the shared pilot envelope and instrument drift/lag metrics
  - [ ] 8.5 Require product, animal-content, privacy, and child-safety approval before enabling a trait model version
  - _Requirements: 5.4, 7.1–7.6, 10.1–10.5_