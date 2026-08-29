# Project Structure and Spec Boundaries

```text
.kiro/
  steering/                     # always-on product and engineering rules
  specs/
    companion-chat/             # exhibit Q&A, exhibit learning prompt, tone/depth
    spirit-animal-trait-engine/ # signals, deterministic scoring, match, reveal
    memory-trail/               # badges, facts, recap, share-card rendering
src/
  app/                          # React routes and page composition
  features/                     # feature-owned UI and state
  shared/                       # contracts, content client, auth, offline, telemetry
packages/
  contracts/                    # versioned schemas and generated types
  trait-engine/                 # pure deterministic scorer shared by client/server
  content-validator/            # approval and provenance enforcement
infra/                          # infrastructure as code
```

## Ownership rules

- Companion Chat owns free-form question handling and the single curated behavioral question shown at each exhibit. It emits normalized events but does not score them.
- Spirit Animal Trait Engine owns mappings, signal normalization, profile accumulation, confidence, candidate filtering, matching, tie-breaking, and reveal eligibility.
- Memory Trail consumes successful exhibit engagements and approved fact IDs. It does not duplicate factual text or matching logic.
- Shared session, consent, authentication, expiry, content versioning, offline synchronization, and observability contracts live in shared packages rather than any one feature.

## Dependency rules

Feature UI may depend on `contracts` and shared clients. Neither chat nor Memory Trail may implement its own scorer. The trait engine is a pure, side-effect-free package and may not call Bedrock. All factual rendering passes through the content validator. Cross-spec references use requirement IDs and Kiro file references where useful.