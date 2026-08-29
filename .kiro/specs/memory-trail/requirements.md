# Memory Trail Requirements

## Purpose

Memory Trail records each distinct engaged exhibit, one approved fun fact, and one approved badge; shows visit progress; builds an end-of-visit recap; and renders the Spirit Animal result as an Instagram Story-sized or photobooth-style share asset. The feature never invents animal facts or exposes private profile inputs.

## 1. Per-exhibit trail capture

### Acceptance criteria

1.1 WHEN a consented session records its first valid visit to an active exhibit, THE SYSTEM SHALL create exactly one trail entry for that exhibit.

1.2 WHEN the same exhibit is revisited, THE SYSTEM SHALL update allowed entry metadata without adding another animal, visit count, or badge.

1.3 WHEN a trail entry is created, THE SYSTEM SHALL always associate the approved animal ID, compatible content version, and first-visited timestamp, and SHALL associate the lead fun-fact ID and badge asset ID only when each referenced record is approved and compatible.

1.4 IF the fun fact or badge is missing, retired, unapproved, or from an incompatible content version, THE SYSTEM SHALL omit the invalid element and show a content-pending state rather than substituting another animal's content.

1.5 WHEN a guest explicitly saves another approved Q&A fact from the same exhibit, THE SYSTEM SHALL allow that fact to replace the representative fun fact without storing unsupported text.

## 2. Trail presentation and progress

### Acceptance criteria

2.1 WHEN the guest opens Memory Trail, THE SYSTEM SHALL show each distinct visited animal once with its approved common name, badge, representative fact, and visit order.

2.2 THE SYSTEM SHALL show progress toward the 10-distinct-animal definitive-reveal minimum without exposing trait values, answer mappings, confidence components, or candidate rankings.

2.3 WHEN fewer than 10 distinct animals are recorded, THE SYSTEM SHALL use encouraging non-judgmental language and SHALL NOT imply that rapid completion is safer or better.

2.4 WHEN an exhibit's content is temporarily unavailable, THE SYSTEM SHALL preserve the visit marker and resolve display content only from a compatible approved manifest.

2.5 THE SYSTEM SHALL NOT display raw free-form questions, behavioral answers, dwell time, follow-up counts, or social identity in Memory Trail.

## 3. End-of-visit recap

### Acceptance criteria

3.1 WHEN at least one trail entry exists, THE SYSTEM SHALL generate a recap containing the distinct animals visited, their approved badges, and representative approved fun facts.

3.2 WHEN a Trait Engine `RevealProjection` is present, THE SYSTEM SHALL include only its result state, winning visited animal, and approved reveal fragments.

3.3 WHEN the result state is `IN_PROGRESS` or `UNAVAILABLE`, THE SYSTEM SHALL generate a useful trail recap without forcing or fabricating a Spirit Animal.

3.4 WHEN the result is `PRELIMINARY`, THE SYSTEM SHALL label it as an early connection and visually distinguish it from a definitive Spirit Animal reveal.

3.5 WHEN recap content is assembled, THE SYSTEM SHALL validate every factual and reveal fragment against the active compatible approved content version.

## 4. Instagram Story asset

### Acceptance criteria

4.1 WHEN a definitive or preliminary animal result is available, THE SYSTEM SHALL render an English 1080-by-1920-pixel portrait asset using an approved template associated with that animal and result state.

4.2 THE SYSTEM SHALL place essential text and imagery within a documented safe area so Instagram interface overlays do not obscure the result.

4.3 THE SYSTEM SHALL include the approved animal name, result label, up to three approved reveal lines, park branding, and a playful-not-scientific qualifier.

4.4 THE SYSTEM SHALL NOT include raw answers, profile scores, confidence percentages, dwell data, social handles, exact visit times, session IDs, or hidden metadata that identifies the guest.

4.5 WHEN the Web Share API supports file sharing, THE SYSTEM SHALL offer the rendered file to the device share sheet; otherwise it SHALL offer an accessible download and brief posting instructions.

4.6 THE SYSTEM SHALL NOT promise direct Instagram Story publishing from the web or require Instagram login to create or share the asset.

## 5. Photobooth template

### Acceptance criteria

5.1 WHEN a result animal is available, THE SYSTEM SHALL offer an approved animal-themed photobooth frame as an optional alternative to the Story-only card.

5.2 WHEN the guest chooses to add a photo, THE SYSTEM SHALL request camera or file permission only at that moment and SHALL also offer a no-photo card.

5.3 WHEN supported, THE SYSTEM SHALL compose the guest photo and approved frame locally on the device so the photo is not uploaded to park infrastructure.

5.4 IF server-side photo processing or public hosting is enabled later, THE SYSTEM SHALL obtain explicit upload consent, run configured image moderation, block public generation when moderation does not pass, and delete originals and derivatives no later than session expiry.

5.5 THE SYSTEM SHALL NOT perform face recognition, identity matching, demographic inference, emotion inference, or animal identification on guest photos.

5.6 WHEN a photo composition fails or the guest denies permission, THE SYSTEM SHALL preserve access to the standard result card and recap.

## 6. Availability, sharing, and deletion

### Acceptance criteria

6.1 WHEN a share asset is created on park infrastructure, THE SYSTEM SHALL prevent its URL, object authorization, and metadata from remaining accessible beyond the session's 48-hour expiry.

6.2 WHEN server time reaches session expiry, THE SYSTEM SHALL deny recap and share-asset reads even if asynchronous DynamoDB TTL or S3 lifecycle deletion has not completed.

6.3 WHEN an asset is downloaded or shared to the guest's device or third-party app, THE SYSTEM SHALL explain that the park can no longer revoke that external copy.

6.4 THE SYSTEM SHALL use unguessable, scoped, short-lived asset URLs and SHALL NOT create publicly enumerable galleries.

6.5 THE SYSTEM SHALL retain only non-identifying aggregate generation/share-attempt metrics after expiry and SHALL NOT retain guest photos, trail entries, or reveal content links.

## 7. Offline and low-connectivity behavior

### Acceptance criteria

7.1 WHEN approved exhibit bundles are cached, THE SYSTEM SHALL add trail entries, facts, and badges locally while offline and queue idempotent synchronization events.

7.2 WHEN result data and template assets are cached, THE SYSTEM SHALL render and download the recap or card locally without requiring Bedrock, Rekognition, Polly, or a server rendering request.

7.3 WHEN connectivity returns before expiry, THE SYSTEM SHALL reconcile trail entries by exhibit ID, preserve first-visit order, and adopt the server's canonical RevealProjection.

7.4 IF a hosted share link cannot be created because of connectivity, THE SYSTEM SHALL offer local download or retry without discarding the recap.

7.5 WHEN the cached content/model version is incompatible with the canonical session version, THE SYSTEM SHALL keep raw event IDs queued and SHALL NOT render mixed-version factual content.

## 8. Accessibility and child safety

### Acceptance criteria

8.1 THE SYSTEM SHALL provide a semantic text recap equivalent for every visual Story or photobooth asset.

8.2 THE SYSTEM SHALL provide approved alt text for animal and badge imagery and SHALL preserve readability at 200 percent text zoom in the interactive recap.

8.3 THE SYSTEM SHALL NOT pressure guests to post publicly, rank guests, compare one Spirit Animal as better than another, or expose a child's personal information.

8.4 WHEN invoking a device share sheet, THE SYSTEM SHALL clearly indicate that the guest is leaving the park-controlled experience and should review the destination audience.

8.5 THE SYSTEM SHALL keep photo capture optional and SHALL NOT use manipulative permission prompts.

## 9. Performance and concurrent use

### Acceptance criteria

9.1 UNDER the shared pilot load envelope, THE SYSTEM SHALL return trail state at p95 under 500 ms excluding network latency.

9.2 ON supported reference mobile devices, THE SYSTEM SHALL render a cached standard Story card at p95 under 3 seconds without blocking trail navigation.

9.3 THE SYSTEM SHALL serve immutable badges, animal artwork, fonts, and templates through CloudFront with versioned cache keys.

9.4 WHEN server rendering or upload features are overloaded, THE SYSTEM SHALL degrade to local rendering/download before rejecting the recap journey.

9.5 THE SYSTEM SHALL expose redacted metrics for distinct trail size, fact-save rate, card-render success, local versus hosted path, moderation outcome, share-sheet invocation, latency, cache failure, and expiry denial.

## 10. Localization readiness and service boundaries

### Acceptance criteria

10.1 THE SYSTEM SHALL resolve recap labels, qualifiers, template copy, alt text, and posting instructions through locale keys even though MVP publishes only English.

10.2 THE SYSTEM SHALL associate templates with locale and content version so a future translated asset cannot combine unreviewed text or incompatible font layouts.

10.3 THE SYSTEM SHALL NOT use Amazon Bedrock to write recap or reveal facts and SHALL NOT use Amazon Polly because voice is outside MVP.

10.4 THE SYSTEM SHALL use Amazon Rekognition only in the explicitly enabled server-upload moderation path and never for animal identification or guest profiling.

10.5 THE SYSTEM SHALL use DynamoDB as the short-lived canonical trail/share metadata store while keeping static template assets and optional expiring generated objects in S3.