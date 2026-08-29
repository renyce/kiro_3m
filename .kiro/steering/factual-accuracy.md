# Factual-Accuracy Guardrail

This rule is mandatory across chat, exhibit prompts, matching, badges, recap, and share assets.

## Source-of-truth rule

A real-animal fact, behavior, habitat claim, diet claim, conservation claim, trait, comparison, or first-person animal statement may be shown only when it maps to an approved, versioned record in the curated content store. General model knowledge is never evidence.

Every factual output must carry internal provenance: `contentVersion`, one or more `factIds` or `traitEvidenceIds`, approval status, and locale. Only `APPROVED` records that are effective at request time may be served.

## Safe generation boundary

- Amazon Bedrock may classify intent, rank approved records, choose an approved response variant, and select non-factual conversational wrappers.
- Bedrock must not originate, paraphrase, combine, or infer factual clauses for guest display in MVP.
- Guest-facing factual clauses are assembled from curator-approved text variants. Dynamic wrappers must come from a reviewed allowlist and contain no animal claims.
- Behavioral questions, answer options, option-to-trait mappings, animal vectors, reveal lines, badges, and fun facts are curator-authored and approved—not generated live.
- A response validator rejects missing IDs, stale versions, unapproved records, cross-exhibit leakage, and output text not reproducible from approved fragments.

## Unknown and closest-answer behavior

If no approved record directly answers a question, do not guess. Select the nearest relevant approved record above the configured relevance floor and explicitly label it as the closest verified detail rather than a direct answer. If nothing meets the floor, say that the park does not yet have a verified answer and suggest an approved topic or staff assistance.

## Editorial workflow

Content progresses `DRAFT -> IN_REVIEW -> APPROVED -> RETIRED`. Approval records curator ID, reviewer ID, timestamps, source citation, source access date, and immutable version. Updating approved content creates a new version. Retired or expired content is immediately excluded from retrieval and cached bundles at the next manifest check.

## Enforcement

Treat unsupported-fact rate as a release-blocking metric with a target of zero. Log fact IDs and validation outcomes, not unnecessary question text. Any factuality incident disables the affected content version through a kill switch and falls back to known-safe content.