# Spirit Animal Trait Engine Design

## Overview

The Trait Engine is a pure, deterministic TypeScript package used by both Lambda and the React client. It consumes versioned current-state signals, not chat prose. It produces a private trait profile, ranked visited-animal candidates, confidence components, and a reveal state. Bedrock, Rekognition, and Polly do not participate in scoring or matching.

The provisional schema below is intentionally replaceable when the park supplies its final mapping schema. Stable adapters isolate stored events from scorer internals.

## Provisional trait dimensions

All dimensions are neutral bipolar scales in `[-1,1]`. They are playful comparison axes, not validated personality measures.

| Key | `-1` endpoint | `+1` endpoint | Allowed primary evidence |
|---|---|---|---|
| `social_orientation` | prefers solo moments | prefers group moments | explicit answers |
| `activity_window` | night/twilight leaning | daytime leaning | explicit answers only |
| `risk_style` | cautious | bold | explicit answers only |
| `decision_pace` | waits and watches | acts quickly | explicit answers; weak long-dwell evidence only |
| `resource_strategy` | actively searches | waits/ambushes | explicit answers only |
| `novelty_style` | familiar/routine | exploratory | explicit answers; weak follow-up evidence only |

Endpoint labels and descriptions are guest-facing only when curator-approved. No endpoint is better than another.

## Versioned schemas

```ts
type TraitKey =
  | 'social_orientation'
  | 'activity_window'
  | 'risk_style'
  | 'decision_pace'
  | 'resource_strategy'
  | 'novelty_style';

interface TraitModel {
  schemaVersion: string;
  traitModelVersion: string;
  formulaVersion: string;
  status: 'DRAFT' | 'APPROVED' | 'DISABLED';
  dimensions: Array<{
    key: TraitKey;
    lowLabelKey: string;
    highLabelKey: string;
    descriptionKey: string; // resolved through approved locale-tagged content
    globalWeight: number;       // MVP default 1.0
    explicitCoverageTarget: number; // MVP default 2.0
    allowedSignalTypes: Array<'EXPLICIT' | 'DWELL' | 'FOLLOW_UP'>;
  }>;
  thresholds: RevealThresholds;
}

interface QuestionOptionMapping {
  questionId: string;
  optionId: string;
  traitModelVersion: string;
  contributions: Partial<Record<TraitKey, {
    value: number;          // [-1,1]
    evidenceWeight: number; // (0,1], normally 1.0 total per option
    rationale: string;      // curator-facing
  }>>;
  curatorId: string;
  reviewerId: string;
  status: 'APPROVED' | 'RETIRED';
}

interface AnimalTraitVector {
  animalId: string;
  exhibitId: string;
  traitModelVersion: string;
  traits: Record<TraitKey, {
    value: number;             // [-1,1]
    evidenceConfidence: number; // (0,1], curator assigned
    evidenceFactIds: string[];
    definitiveRevealLineIds: string[];
    preliminaryRevealLineIds: string[];
  }>;
  status: 'APPROVED' | 'RETIRED';
}
```

Publication requires all six animal dimensions for definitive-candidate eligibility. Every value requires approved evidence fact IDs. The publication process blocks unsupported mappings and ensures reveal lines make no claim beyond linked evidence.

## Event and current-state model

```ts
type TraitEvent =
  | { type: 'EXHIBIT_OPENED'; eventId: string; sessionId: string; exhibitId: string; animalId: string; occurredAt: string }
  | { type: 'BEHAVIOR_ANSWER_SET'; eventId: string; sessionId: string; exhibitId: string; questionId: string; optionId: string; mappingVersion: string; occurredAt: string }
  | { type: 'ACTIVE_DWELL_FINALIZED'; eventId: string; sessionId: string; exhibitId: string; activeSeconds: number; baselineVersion: string; occurredAt: string }
  | { type: 'FOLLOW_UP_ACCEPTED'; eventId: string; sessionId: string; exhibitId: string; occurredAt: string };
```

DynamoDB stores idempotent event items and a session projection. `BEHAVIOR_ANSWER_SET` projects to one current answer keyed by exhibit. Dwell is measured only while the exhibit route is foregrounded and the user has interacted recently; the server clamps it to the approved maximum. Follow-ups are capped at three per exhibit.

## Passive-signal normalization

Passive signals are deliberately one-sided and weak so absence never becomes a negative personality judgment.

### Long active dwell

Each exhibit has approved `p50ActiveSeconds` and `p90ActiveSeconds` baselines after launch calibration. If baselines are missing or `p90 <= p50`, dwell contributes nothing.

```text
longDwell = clamp((activeSeconds - p50) / (p90 - p50), 0, 1)
value(decision_pace) = -1
rawWeight = 0.15 * longDwell
```

This represents weak evidence for waiting/watching. Time below median contributes nothing. Active seconds are capped, and hidden/background time is excluded.

### Follow-up questions

Zero follow-ups contribute nothing. Accepted safe follow-ups per exhibit are capped at three.

```text
followUpStrength = min(acceptedFollowUps, 3) / 3
value(novelty_style) = +1
rawWeight = 0.15 * followUpStrength
```

### Passive cap

For dimension `d`, let `E_d` be total explicit weight and `P_d` raw passive weight. Applied passive weight is:

```text
P'_d = min(P_d, max(0.10, 0.25 * E_d))
```

Passive evidence can shape an early profile, but definitive explicit coverage is computed from `E_d` only. Product calibration may lower these coefficients in a new formula version; it may not silently alter an active version.

## Profile accumulation

For every contribution `i` on dimension `d`, with value `x_i` and applied weight `w_i`:

```text
profileValue_d = sum(w_i * x_i) / sum(w_i)
```

If total applied weight is zero, the dimension is `UNKNOWN`; do not substitute zero. Preserve:

```ts
interface ProfileDimension {
  value?: number;
  explicitWeight: number;
  passiveRawWeight: number;
  passiveAppliedWeight: number;
  explicitCoverage: number; // min(1, explicitWeight / explicitCoverageTarget)
}
```

The profile is recomputed from the current answer projection and normalized passive projection after every accepted event. This makes answer revisions and event replay deterministic.

## Candidate selection

1. Build the set of distinct visited animal IDs.
2. Join only `APPROVED` animal vectors matching the session's immutable `traitModelVersion`.
3. Validate all required dimensions and evidence IDs against the active content manifest.
4. Exclude invalid candidates; never add unvisited animals.
5. Require at least one known profile dimension to rank. Reveal gates impose stronger coverage requirements.

## Matching formula

For each known profile dimension `d` and candidate `c`:

```text
q_d = globalWeight_d
      * explicitCoverage_d
      * animalEvidenceConfidence_c,d

distance_c = sum(q_d * abs(profileValue_d - animalValue_c,d) / 2)
             / sum(q_d)

similarity_c = 1 - distance_c
```

`abs(a-b)/2` normalizes distance to `[0,1]`. Dimensions with zero explicit coverage do not affect the canonical candidate ranking; passive signals refine profile values only where explicit evidence exists for full matching. For a preliminary ranking with no explicit coverage on a dimension, a separate capped passive quality of at most `0.10` may be used, and the result can never become definitive from that evidence.

Calculate `explicitSimilarity_c` using a profile rebuilt from explicit answer contributions only and the same formula.

### Tie-breaking

Set `tieEpsilon = 0.02` in formula version 1. Candidates within `0.02` of the highest similarity form the tie set.

1. Keep candidates with the highest `explicitSimilarity` within numeric tolerance `0.001`.
2. Keep candidates with the greatest number of **strong overlaps**, defined as covered dimensions where `abs(profileValue - animalValue) <= 0.25`, explicit coverage is at least `0.50`, and animal evidence confidence is at least `0.80`.
3. If still tied, compute `HMAC-SHA256(serverMatchSalt, sessionId | animalId | traitModelVersion)` and select the lexicographically greatest digest.

The seed makes the final tie deterministic per session without an editorially favored animal. Store only the tie-break reason and winning digest prefix in expiring audit state.

## Confidence formula

Compute:

```text
V = min(distinctVisited / 10, 1)
R = min(currentExplicitAnswers / 10, 1)
C = sum(globalWeight_d * explicitCoverage_d) / sum(globalWeight_d)
S = winningSimilarity
M = if eligibleCandidateCount < 2
      then 0
      else clamp((winningSimilarity - runnerUpSimilarity) / 0.15, 0, 1)

Q = clamp(0.25*V + 0.25*R + 0.20*C + 0.20*S + 0.10*M, 0, 1)
```

`Q` is an internal confidence measure, not a scientific probability and not displayed as a percentage. Fixed coefficients change only through a new formula version.

### Example

With 10 visits (`V=1`), 8 answers (`R=.8`), coverage `.72`, winner similarity `.84`, and margin `.06` (`M=.4`):

```text
Q = .25 + .20 + .144 + .168 + .04 = .802
```

The score can qualify if all other definitive gates pass.

## Reveal-state decision table

| State | Conditions |
|---|---|
| `DEFINITIVE` | visits >= 10; current answers >= 6; at least 4 dimensions have explicit coverage >= .50; `C >= .60`; `Q >= .65`; eligible winner exists |
| `PRELIMINARY` | eligible visited animals >= 3; current answers >= 2; at least 2 explicitly covered dimensions; a winner exists; any definitive condition fails |
| `IN_PROGRESS` | minimum preliminary conditions fail |
| `UNAVAILABLE` | model/version disabled, no evidence-valid candidate, or data integrity failure |

Below 10 visits, a result can only be `PRELIMINARY`. At or above 10 visits, low evidence still produces `PRELIMINARY`, never a forced definitive match. `IN_PROGRESS` names no animal.

## Reveal composition

For `DEFINITIVE`, select up to three strongest overlaps ranked by `q_d * (1 - normalizedDistance_d)`. Resolve only curator-approved definitive reveal line IDs for the winner and those dimensions. For `PRELIMINARY`, use separate qualified lines. A deterministic template assembles title, disclaimer, and lines. No LLM writes or paraphrases the result.

Output to Memory Trail:

```ts
interface RevealProjection {
  sessionId: string;
  resultState: 'DEFINITIVE' | 'PRELIMINARY' | 'IN_PROGRESS' | 'UNAVAILABLE';
  animalId?: string;
  revealLineIds: string[];
  traitModelVersion: string;
  formulaVersion: string;
  contentVersion: string;
  expiresAt: string;
}
```

Raw answers, profile vectors, scores, and runner-up details are not included.

## Runtime architecture

```mermaid
flowchart LR
  Events[Idempotent events] --> Ingest[API Gateway + Event Lambda]
  Ingest --> DDB[(DynamoDB events/projection)]
  DDB --> Score[Pure TypeScript scorer]
  Model[Approved model bundle S3/CloudFront] --> Score
  Score --> Projection[Profile + reveal projection]
  Projection --> DDB
  Projection --> Trail[Memory Trail]
  Model --> Client[React offline scorer]
```

DynamoDB on-demand tables use `sessionId` partitioning. Lambda conditionally writes idempotency and projection versions. A stream-based retry can repair projections after durable event acceptance. The synchronous path returns current progress quickly; a `projectionVersion` prevents out-of-order overwrites.

## Offline and reconciliation

The client downloads the exact model bundle referenced by the session. The same scorer package runs against local current-state projections. An offline result is labeled a local preview until the server accepts all events and returns the same formula/model versions. A hash over sorted current inputs and output detects drift. Expired sessions reject synchronization and clear local state.

## AWS service placement

- **DynamoDB:** events, current answers, passive aggregates, private profile, candidate audit, reveal projection, idempotency, TTL.
- **S3/CloudFront:** immutable signed trait-model bundles for Lambda/client parity.
- **Lambda/API Gateway:** validation, projection, scoring, expiry enforcement, reconciliation.
- **Bedrock:** explicitly excluded from signal mapping, scoring, confidence, candidate selection, ties, and reveal prose.
- **Rekognition:** no role.
- **Polly:** no role because MVP is text-only.

## Capacity, observability, and privacy

A score over 20 candidates and six dimensions is constant-small work. Target p95 below 500 ms for ingestion plus synchronous projection at the pilot envelope. Monitor conditional-write conflicts, event-to-projection lag, invalid mappings, exclusions, score distribution, tie rate, reveal states, and client/server hash drift. Use aggregate metrics that cannot reconstruct a guest profile after expiry.

Every API checks server expiry before reading or writing. TTL cleans records asynchronously; inaccessible expired data is never returned. Audit details, source events, projections, and model-result links all inherit the session expiry. The share boundary receives only `RevealProjection`.

## Requirement traceability

- Model and mappings: 1.1–1.5
- Signals and profile: 2.1–3.6
- Candidates and matching: 4.1–5.5
- Confidence and gates: 6.1–7.6
- Narration boundary: 8.1–8.5
- Offline/privacy: 9.1–9.5
- Operations/explainability: 10.1–10.5