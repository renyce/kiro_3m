# Companion Chat Design

## Overview

The feature is a text-only React PWA route reached by `https://<park-domain>/e/<opaqueExhibitCode>`. It uses curator-approved display variants as the only factual output. Amazon Bedrock helps classify a question and select relevant approved records but never supplies guest-visible animal knowledge. This design implements the project steering in `#[[file:.kiro/steering/factual-accuracy.md]]` and `#[[file:.kiro/steering/child-safety.md]]`.

## Architecture

```mermaid
flowchart LR
  QR[Map or exhibit QR] --> PWA[React PWA / CloudFront]
  PWA --> API[API Gateway]
  API --> Session[Session Lambda]
  API --> Chat[Chat Orchestrator Lambda]
  API --> Event[Event Lambda]
  Session --> DDB[(DynamoDB)]
  Event --> DDB
  Chat --> Cache[Approved exhibit bundle cache]
  Cache --> S3[(S3 versioned bundles)]
  Chat --> BR[Amazon Bedrock safety/intent/ranking]
  Chat --> Gate[Deterministic provenance gate]
  Gate --> PWA
  PWA <--> IDB[(IndexedDB cache/outbox)]
```

CloudFront serves the app and immutable content bundles. DynamoDB stores the active content manifest, session state, consent, current exhibit answers, and idempotent events. A publication pipeline validates curated records and exports signed manifests and per-exhibit bundles to S3.

## Curated content schema

```ts
type ApprovalStatus = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'RETIRED';
type DepthMode = 'GENERAL' | 'ENTHUSIAST';

interface ExhibitContentBundle {
  schemaVersion: string;
  contentVersion: string;
  exhibitId: string;
  animalId: string;
  opaqueExhibitCode: string;
  locale: 'en';
  commonName: string;
  status: ApprovalStatus;
  effectiveAt: string;
  retiredAt?: string;
  leadFactId: string;
  facts: FactRecord[];
  behavioralQuestion: BehavioralQuestionRecord;
  safeTopicSuggestions: string[];
  sourceManifestHash: string;
}

interface FactRecord {
  factId: string;
  topics: string[];
  intents: string[];
  variants: {
    general: string;       // complete approved factual fragment
    enthusiast?: string;  // approved additional depth
    firstPerson?: string; // optional approved in-character rendering
  };
  embedding?: number[];   // generated from approved text; never displayed
  source: {
    title: string;
    uri?: string;
    publisher: string;
    accessedAt: string;
  };
  curatorId: string;
  reviewerId: string;
  approvedAt: string;
  status: ApprovalStatus;
}

interface BehavioralQuestionRecord {
  questionId: string;
  learningFactId: string;
  promptGeneral: string;
  promptEnthusiast?: string;
  options: Array<{ optionId: string; label: string }>;
  traitMappingVersion: string; // mappings are owned by Trait Engine
  status: ApprovalStatus;
}
```

Publication fails if IDs are duplicated, referenced facts are absent, provenance is incomplete, first-person text changes meaning, unsafe language is detected, or any question option lacks a trait mapping. Published bundles are immutable; corrections create a new version.

## Q&A response contract

```ts
interface CuratedChatResponse {
  requestId: string;
  exhibitId: string;
  contentVersion: string;
  mode: 'DIRECT' | 'CLOSEST' | 'UNAVAILABLE' | 'SAFETY_REDIRECT';
  wrapperId: string;
  fragments: Array<{
    factId: string;
    variant: 'general' | 'enthusiast' | 'firstPerson';
    exactText: string;
  }>;
  suggestedTopicKeys: string[];
  expiresAt: string;
}
```

The client renders only this structured contract. It does not render free-form model output.

## Online Q&A flow

1. Validate signed session, consent mode, server-side expiry, rate limit, exhibit code, and active manifest.
2. Run family-safety and intent classification. Bedrock returns structured labels only; a deterministic safety fallback applies if the model fails.
3. Load only the current exhibit's approved bundle from the Lambda cache or S3.
4. Build candidate facts using approved topic tags, lexical scoring, and precomputed embeddings. With only 15–20 exhibits, Lambda can calculate cosine similarity over one compact exhibit partition; no separate vector database is required for the pilot.
5. Bedrock may rerank candidate IDs using the question and approved candidate metadata. It returns IDs and intent—not prose.
6. Apply thresholds configured by content version, initially `direct >= 0.78` and `closest >= 0.55`. These values must be calibrated against curator-labeled question sets before launch.
7. Select exact `GENERAL` or `ENTHUSIAST` display variants. Add a reviewed non-factual wrapper by ID.
8. The provenance gate reconstructs the expected output, verifies active status and exhibit/version scope, and rejects any mismatch.
9. Return structured fragments. Emit redacted telemetry containing intent, selected IDs, scores, latency, and fallback mode, but not raw text by default.

A closest response must use the explicit closest wrapper. An unavailable response contains no animal claim.

## Behavioral-question flow

The lead fact and single behavioral question are included in the exhibit bundle. A visit emits `EXHIBIT_OPENED`. Selecting an option emits `BEHAVIOR_ANSWER_SET` with `questionId`, `optionId`, and `traitMappingVersion`. Revisions use the same logical answer key and a new event ID; the server projects last valid write by server receipt while retaining `occurredAt` for diagnostics. The Trait Engine owns interpretation.

## Session and access design

The map entry creates a signed anonymous session by default and stores a revocable session locator in that browser storage context. Later map or exhibit scans resolve and reuse the active locator; they do not create a second profile. Successful eligible Instagram linking atomically upgrades the same session while preserving `sessionId`, visits, answers, trail, `createdAt`, and `expiresAt`. An Instagram button appears only behind a remotely controlled capability flag after the integration passes Meta review and confirms support for the target guest account population. Because current Meta platform paths center on eligible professional accounts, failure always returns to the existing guest session. Social access stores only a provider subject surrogate needed for the active session; provider tokens remain server-side and are deleted at or before expiry. Cleared storage, private-browser isolation, and cross-browser use cannot be linked reliably without invasive device identification, so the app states that limitation and never fingerprints a device.

Each API checks `now < expiresAt`. DynamoDB TTL cleans up later but never extends access. Event records, projected answers, cached server state, and hosted assets use the same expiry partition. The client clears session caches when expiry is observed.

## Offline design

After map entry, the service worker fetches the active English pilot manifest and compact exhibit bundles. IndexedDB stores bundles by `(contentVersion, exhibitId)`, current answers, and an encrypted/scope-limited outbox where platform support permits. Offline questions use deterministic token/topic similarity over approved cached facts; they never call Bedrock. A lower offline direct threshold is not allowed. If confidence is insufficient, the UI uses the unavailable wrapper.

Queued events use UUIDv7 IDs and synchronize in order. The server deduplicates `(sessionId,eventId)`, validates that the event occurred before expiry, and rejects incompatible schema/content versions. Server receipt after expiry does not resurrect the session.

## AWS service responsibilities

- **Amazon Bedrock:** safety/intent labels and candidate-ID ranking. No guest-visible factual prose.
- **Amazon DynamoDB:** sessions, consent, exhibit answer projection, event/idempotency records, active manifest pointer.
- **Amazon Rekognition:** no Companion Chat role and no animal identification role.
- **Amazon Polly:** excluded because voice was explicitly removed.
- **S3 + CloudFront:** React assets and immutable approved exhibit bundles.
- **API Gateway + Lambda:** authenticated orchestration, throttling, provenance validation, and event ingestion.

## Security and safety

Use opaque exhibit codes so routes do not expose internal keys. Apply WAF/rate limits per session and IP with accessibility-safe burst allowances. Cap input length, normalize Unicode, reject prompt-injection attempts to override content restrictions, and treat model output as untrusted. Encrypt in transit and at rest. Logs use request/session surrogates and redact question text, OAuth data, and answer labels where not operationally required.

## Capacity and failure behavior

DynamoDB uses on-demand capacity with high-cardinality session partitions. Lambda keeps compact bundles in memory and reserves chat concurrency based on measured Bedrock quota. API Gateway returns `429` with retry guidance; the PWA immediately offers cached approved content. Circuit breakers bypass Bedrock after repeated failures. Load tests cover synchronized exhibit scans, chat bursts, offline replay, hot exhibits, and expiry boundaries at the steering load envelope.

## Accessibility and future localization

Use semantic headings, an announced response status region, persistent text labels, 44x44 CSS-pixel touch targets, visible focus, reduced motion, and no color-only state. English is the sole published locale in MVP, but all wrappers, prompts, labels, facts, and topic suggestions have locale keys. Future languages require separate curator approval, locale-specific embeddings and thresholds, safety evaluation, text expansion tests, and no cross-locale fallback for factual fragments.

## Requirement traceability

- QR/session flow: 1.1–1.9
- Curated learning and provenance: 2.1–2.4, 3.1–3.7
- Behavioral question: 4.1–4.6
- Tone and safety: 5.1–6.4
- Privacy/expiry: 7.1–7.5
- Offline: 8.1–8.5
- Accessibility/performance/localization: 9.1–9.5