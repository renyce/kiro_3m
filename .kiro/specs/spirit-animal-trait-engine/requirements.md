# Spirit Animal Trait Engine Requirements

## Purpose

The Trait Engine deterministically converts approved behavioral answers and weak passive engagement signals into a private running trait profile, matches that profile only against visited pilot-zone animals using curated animal vectors, and controls definitive versus preliminary reveals. Amazon Bedrock does not score, match, infer traits, or write factual reveal claims.

## Glossary

- **Distinct visit:** One consented `EXHIBIT_OPENED` event for a unique active exhibit in the session.
- **Explicit signal:** A selected answer option with an approved, versioned option-to-trait mapping.
- **Passive signal:** Approximate app-active dwell time or accepted follow-up count, mapped with deliberately low weight.
- **Candidate:** A visited animal with an approved complete animal-trait vector for the active mapping version.
- **Definitive reveal:** A result that meets visit, evidence, coverage, and confidence gates.
- **Preliminary connection:** A clearly qualified, lower-evidence result that is not presented as final.

## 1. Versioned trait model

### Acceptance criteria

1.1 THE SYSTEM SHALL define every trait dimension as a curated versioned record with a stable key, two neutral endpoint labels, description, global weight, and permitted signal types.

1.2 THE SYSTEM SHALL normalize option contributions and animal trait values to the closed interval `[-1, 1]` and SHALL reject out-of-range values.

1.3 WHEN an animal vector is published, THE SYSTEM SHALL require approved evidence IDs for every real-animal trait value and SHALL reject model-generated or unsupported values.

1.4 WHEN a behavioral question is published, THE SYSTEM SHALL require every option to have an approved sparse contribution vector and non-negative evidence weights.

1.5 THE SYSTEM SHALL calculate a session with one immutable `traitModelVersion` and SHALL NOT mix question mappings, animal vectors, or formulas from different versions.

1.6 WHEN trait endpoint labels, descriptions, or reveal references are resolved for display, THE SYSTEM SHALL use approved locale keys for the session locale and SHALL NOT fall back to factual text from another locale.

## 2. Signal collection and deduplication

### Acceptance criteria

2.1 WHEN a guest opens an active exhibit with profiling consent, THE SYSTEM SHALL count at most one distinct visit for that exhibit.

2.2 WHEN a guest sets or changes a behavioral answer, THE SYSTEM SHALL keep one current explicit answer per exhibit and recompute from current answers rather than double-counting revisions.

2.3 WHEN app-active dwell time is measured, THE SYSTEM SHALL exclude background, hidden-tab, disconnected, and time beyond configured per-exhibit caps.

2.4 WHEN accepted follow-up questions are counted, THE SYSTEM SHALL cap the contribution per exhibit and SHALL NOT treat zero follow-ups as negative evidence.

2.5 WHEN duplicate or replayed events arrive, THE SYSTEM SHALL deduplicate by `(sessionId,eventId)` and produce the same profile and match.

2.6 IF profiling consent is absent or withdrawn, THE SYSTEM SHALL stop accepting new profile signals and remove the active profile within the session deletion workflow.

## 3. Signal weighting and profile accumulation

### Acceptance criteria

3.1 THE SYSTEM SHALL give explicit behavioral answers materially more influence than passive signals.

3.2 THE SYSTEM SHALL cap applied passive evidence per dimension to prevent dwell time or follow-up behavior from dominating explicit answers.

3.3 WHEN contributions exist for a dimension, THE SYSTEM SHALL compute its profile value as a deterministic weighted mean and preserve explicit weight, passive weight, and coverage separately.

3.4 WHEN no valid contribution exists for a dimension, THE SYSTEM SHALL mark that dimension unknown rather than assigning a neutral value.

3.5 THE SYSTEM SHALL NOT infer age, intelligence, diagnosis, protected characteristics, precise location, or real-world personality beyond the approved playful trait dimensions.

3.6 THE SYSTEM SHALL keep the running trait vector and score details hidden from the guest before reveal.

## 4. Candidate eligibility

### Acceptance criteria

4.1 WHEN matching runs, THE SYSTEM SHALL consider only animals from distinct exhibits visited in the current session.

4.2 THE SYSTEM SHALL exclude an animal whose trait vector is missing, unapproved, retired, incompatible with the session model version, or missing required evidence.

4.3 THE SYSTEM SHALL NOT substitute an unvisited animal even if it would score higher.

4.4 IF no visited animal is eligible, THE SYSTEM SHALL withhold an animal result and explain that the trail needs more verified exhibit content or engagement.

## 5. Deterministic matching and tie-breaking

### Acceptance criteria

5.1 WHEN eligible candidates and covered profile dimensions exist, THE SYSTEM SHALL compute each candidate's weighted normalized distance and similarity using the documented formula.

5.2 THE SYSTEM SHALL calculate a separate explicit-answer-only similarity for explanation and tie-breaking.

5.3 WHEN top candidates are within the configured tie epsilon, THE SYSTEM SHALL break ties first by explicit-answer-only similarity, then by count of strong covered overlaps, then by a deterministic session-seeded hash.

5.4 GIVEN the same current events, content version, trait model version, and session seed, THE SYSTEM SHALL return the same profile, ranking, confidence, eligibility state, and winner.

5.5 THE SYSTEM SHALL record formula version, candidate IDs, component scores, and tie-break reason in short-lived audit data without exposing them on the share card.

## 6. Confidence calculation

### Acceptance criteria

6.1 THE SYSTEM SHALL calculate confidence from distinct-visit completion, explicit-answer completion, explicit trait coverage, winning similarity, and separation from the runner-up.

6.2 THE SYSTEM SHALL normalize confidence to `[0, 1]` using the documented fixed coefficients and SHALL NOT ask Bedrock or another model to estimate confidence.

6.3 WHEN only one candidate is eligible, THE SYSTEM SHALL set the separation component to zero rather than assuming perfect separation.

6.4 WHEN evidence is contradictory or sparse, THE SYSTEM SHALL preserve the weighted profile but lower coverage, similarity, or separation as dictated by the formula rather than inventing certainty.

## 7. Definitive and preliminary result gates

### Acceptance criteria

7.1 THE SYSTEM SHALL require at least 10 distinct visited animals before a definitive reveal is possible.

7.2 THE SYSTEM SHALL additionally require at least 6 current explicit answers, explicit evidence on at least 4 trait dimensions, explicit coverage score of at least `0.60`, and overall confidence of at least `0.65` for a definitive reveal.

7.3 IF fewer than 10 animals were visited but at least 3 eligible animals, 2 explicit answers, and 2 explicitly covered dimensions exist, THE SYSTEM SHALL show a clearly labeled preliminary connection from visited animals.

7.4 IF 10 animals were visited but another definitive gate fails, THE SYSTEM SHALL show only a preliminary connection when the minimum preliminary gates are met and SHALL identify how to strengthen the match without exposing score internals.

7.5 IF minimum preliminary gates are not met, THE SYSTEM SHALL show a trail-in-progress state without forcing an animal guess.

7.6 THE SYSTEM SHALL NOT describe a preliminary connection as a Spirit Animal determination or definitive result.

## 8. Reveal content

### Acceptance criteria

8.1 WHEN a definitive result is revealed, THE SYSTEM SHALL name the winning visited animal and compose the narrative from approved animal reveal lines tied to the strongest covered trait overlaps.

8.2 WHEN a preliminary connection is shown, THE SYSTEM SHALL use distinct approved preliminary wording and SHALL NOT display a confidence percentage.

8.3 THE SYSTEM SHALL include only supported positive or neutral connections and SHALL NOT frame unmatched traits as flaws.

8.4 THE SYSTEM SHALL describe the result as a playful connection based on this visit, not a diagnosis, destiny, scientific assessment, or literal animal choice.

8.5 THE SYSTEM SHALL pass the result animal ID, approved reveal fragment IDs, result state, and version IDs to Memory Trail without passing raw answers to the share renderer.

## 9. Expiry, offline behavior, and privacy

### Acceptance criteria

9.1 WHEN offline, THE SYSTEM SHALL use the same versioned pure scoring implementation on synchronized local events to present progress and, when eligible, an explicitly local preview.

9.2 WHEN connectivity returns, THE SYSTEM SHALL recompute canonical state on the server and reconcile any preview before publishing a hosted result.

9.3 WHEN server time reaches session expiry, THE SYSTEM SHALL make profile, match, audit, and reveal state inaccessible and SHALL reject late event replay.

9.4 THE SYSTEM SHALL delete or expire profile source events and derived state under the shared 48-hour lifecycle and retain only non-reconstructable aggregate operations metrics.

9.5 THE SYSTEM SHALL NOT include raw answers, dwell measurements, follow-up counts, trait vectors, confidence values, or runner-up rankings in public share assets.

## 10. Performance, resilience, and explainability

### Acceptance criteria

10.1 UNDER the pilot load envelope, THE SYSTEM SHALL project accepted events and return match progress at p95 under 500 ms excluding network latency.

10.2 WHEN a projection fails after an event is durably accepted, THE SYSTEM SHALL retry idempotently and SHALL NOT lose or double-count the event.

10.3 WHEN a mapping version is disabled, THE SYSTEM SHALL stop new matches on that version and show a graceful unavailable state without switching an active session to another version.

10.4 THE SYSTEM SHALL provide an internal curator-readable explanation containing the strongest contributing approved question options and animal evidence IDs for each result.

10.5 THE SYSTEM SHALL expose operational metrics for event lag, invalid mappings, candidate exclusions, reveal-state distribution, confidence components, tie frequency, expiry rejection, and scorer-version drift without retaining guest-level data past expiry.