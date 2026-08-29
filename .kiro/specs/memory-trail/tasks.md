# Memory Trail Implementation Tasks

- [ ] 1. Define trail, badge, template, and share contracts
  - [ ] 1.1 Implement versioned TypeScript schemas for content-status trail entries/projections and Story/photobooth manifests, with optional fact/badge IDs for pending content
  - [ ] 1.2 Define approved badge, animal artwork, fact, reveal-line, alt-text, font, and layout-slot references
  - [ ] 1.3 Validate content compatibility, integrity hashes, text overflow limits, approval state, and expiry metadata
  - [ ] 1.4 Implement English locale-key resolution, locale/template compatibility checks, missing-key validation, and no cross-locale factual fallback
  - _Requirements: 1.3–1.5, 3.5, 10.1–10.5_

- [ ] 2. Build idempotent Memory Trail projection
  - [ ] 2.1 Create one conditional trail entry per valid visited exhibit
  - [ ] 2.2 Preserve deterministic first-visit order and handle repeat visits without duplicates
  - [ ] 2.3 Allow representative-fact replacement only with an approved same-exhibit fact
  - [ ] 2.4 Consume the Trait Engine's minimal RevealProjection without importing raw profile data
  - _Requirements: 1.1–2.5, 3.2_

- [ ] 3. Build the React trail and recap experience
  - [ ] 3.1 Render each animal, badge, representative fact, and progress toward 10 distinct visits
  - [ ] 3.2 Render definitive, preliminary, in-progress, and unavailable recaps with distinct approved wording
  - [ ] 3.3 Preserve a useful recap when no animal result can be shown
  - [ ] 3.4 Add content-pending, offline, synchronization, incompatibility, and expiry states
  - _Requirements: 2.1–3.5, 7.3–7.5_

- [ ] 4. Implement deterministic local Story rendering
  - [ ] 4.1 Build the semantic HTML preview and approved 1080x1920 safe-area layout
  - [ ] 4.2 Load versioned fonts/artwork, enforce text slots, and export a metadata-minimized PNG
  - [ ] 4.3 Integrate Web Share file support with accessible local-download and posting-instruction fallback
  - [ ] 4.4 Ensure cards contain only approved result data and no profile, session, social, or timing internals
  - _Requirements: 4.1–4.6, 8.1–8.4_

- [ ] 5. Implement the optional local photobooth experience
  - [ ] 5.1 Offer no-photo, file-picker, and contextual camera paths without making permission mandatory
  - [ ] 5.2 Implement local orientation correction, manual crop/position, animal frame composition, and export
  - [ ] 5.3 Avoid IndexedDB/source upload persistence and release in-memory photo resources after use
  - [ ] 5.4 Recover to the standard card after denial, decode failure, memory pressure, or render failure
  - _Requirements: 5.1–5.3, 5.5–5.6, 8.5_

- [ ] 6. Add PWA asset caching and offline trail synchronization
  - [ ] 6.1 Precache active English badges, approved minimal templates, frames, fonts, and labels
  - [ ] 6.2 Maintain the ID-only local trail projection and idempotent outbox
  - [ ] 6.3 Reconcile by exhibit ID and earliest valid visit while adopting the canonical server reveal
  - [ ] 6.4 Support local card generation when hosted sharing and AWS services are unavailable
  - _Requirements: 7.1–7.5_

- [ ] 7. Enforce the 48-hour lifecycle and sharing privacy boundary
  - [ ] 7.1 Reject trail/recap/share reads at exact server expiry independently of physical cleanup
  - [ ] 7.2 Bound DynamoDB TTL, S3 lifecycle, presigned operations, and signed URLs to session expiry
  - [ ] 7.3 Clear session-scoped IndexedDB/Cache Storage data and instrument cleanup lag
  - [ ] 7.4 Explain that downloaded or third-party shared copies are controlled by the guest, not revocable by the park
  - _Requirements: 6.1–6.5_

- [ ] 8. Evaluate the optional hosted photo moderation path before enabling it
  - [ ] 8.1 Add an explicit-consent, size/type-limited quarantine upload flow behind a disabled capability flag
  - [ ] 8.2 Integrate Rekognition Content Moderation only and fail closed for hosting while preserving local sharing
  - [ ] 8.3 Strip metadata, isolate objects, prohibit face/identity/demographic/animal analysis, and delete originals promptly
  - [ ] 8.4 Complete privacy, child-safety, moderation-threshold, and operational review before enabling the flag
  - _Requirements: 5.4–5.5, 6.1–6.5, 10.4_

- [ ] 9. Validate accessibility, performance, and resilience
  - [ ] 9.1 Review semantic recap equivalence, approved alt text, zoom, focus, touch targets, and share transitions against WCAG 2.2 AA
  - [ ] 9.2 Validate templates across the reference mobile/browser matrix, Instagram overlay safe areas, long approved text, and memory-constrained devices
  - [ ] 9.3 Load validate trail APIs at the shared pilot envelope and card rendering at p95 under 3 seconds
  - [ ] 9.4 Exercise CDN failure, offline mode, expired sessions, missing assets, overloaded optional upload, and local fallback
  - [ ] 9.5 Instrument redacted projection, render, cache, share-attempt, moderation, and expiry metrics
  - _Requirements: 8.1–9.5_