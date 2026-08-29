# Companion Chat Requirements

## Purpose

Companion Chat provides a text-only, mobile exhibit experience: a guest opens an animal through its unique QR code, reads one verified learning moment, asks free-form questions, and answers one short curated behavioral question. There is no Spirit Guide and no voice in MVP.

## Glossary

- **Approved content:** A versioned curated record in `APPROVED` state with source and reviewer provenance.
- **Direct answer:** Approved content whose topic and intent match the guest's question above the direct-answer threshold.
- **Closest answer:** Relevant approved content that does not directly answer the question and is labeled as such.
- **Exhibit visit:** The first valid opening of an exhibit QR during a session.
- **Depth mode:** `GENERAL` by default or guest-selected `ENTHUSIAST`; both remain family-safe.

## 1. Entry and exhibit context

**User story:** As a park guest, I want each QR code to open the correct animal experience without installing an app.

### Acceptance criteria

1.1 WHEN a guest scans the map entry QR, THE SYSTEM SHALL open the React web app and offer first-class guest access plus Instagram access when that integration is eligible and available.

1.2 WHEN a guest scans a valid exhibit QR, THE SYSTEM SHALL resolve a non-guessable exhibit identifier, bind all chat retrieval to that exhibit, and record no more than one distinct visit for that exhibit per session.

1.3 IF an exhibit QR is unknown, retired, or mapped to an unapproved content version, THE SYSTEM SHALL show a safe error and SHALL NOT substitute another animal.

1.4 WHEN a guest starts a profile, THE SYSTEM SHALL state before consent that behavioral answers, exhibits visited, approximate app-active time at exhibits, and follow-up-question counts are used to build the match.

1.5 WHEN consent is declined, THE SYSTEM SHALL allow browsing approved exhibit facts without collecting profile signals or producing a Spirit Animal result.

1.6 WHEN a session is created, THE SYSTEM SHALL set immutable expiry to server creation time plus 48 hours and show that availability period to the guest.

1.7 WHEN the same browser storage context scans the map or an exhibit QR while its session remains active, THE SYSTEM SHALL reuse the existing profile and session rather than create a second profile.

1.8 WHEN an active guest session successfully links eligible Instagram access, THE SYSTEM SHALL upgrade that same session atomically and preserve its visits, answers, trail, creation time, and expiry.

1.9 IF storage is unavailable, cleared, or isolated by private browsing, THE SYSTEM SHALL avoid device fingerprinting, explain that the previous profile cannot be restored automatically, and allow a new guest session.

## 2. Verified exhibit learning moment

**User story:** As a guest, I want a quick, trustworthy introduction to the animal I am viewing.

### Acceptance criteria

2.1 WHEN an approved exhibit opens, THE SYSTEM SHALL display one curator-selected learning fact for that animal before or alongside the behavioral question.

2.2 WHEN a factual clause is displayed, THE SYSTEM SHALL be able to trace it to an approved `factId`, `contentVersion`, locale, source citation, curator, and reviewer.

2.3 IF the required learning fact is absent or unapproved, THE SYSTEM SHALL disable that exhibit's interactive profile contribution and show a content-unavailable message.

2.4 WHEN first-person animal wording is used, THE SYSTEM SHALL render only a curator-approved first-person variant and SHALL NOT imply literal animal communication.

## 3. Free-form exhibit Q&A

**User story:** As a guest, I want to ask natural-language questions about the animal in front of me.

### Acceptance criteria

3.1 WHEN a guest submits a safe question, THE SYSTEM SHALL search only approved records for the current exhibit and locale.

3.2 IF a direct approved answer meets the configured direct-answer threshold, THE SYSTEM SHALL return approved answer fragments and retain their `factIds` in response provenance.

3.3 IF no direct answer exists but a relevant record meets the closest-answer threshold, THE SYSTEM SHALL state that the exact question is not covered and present the closest verified detail.

3.4 IF no approved record meets the closest-answer threshold, THE SYSTEM SHALL state that no park-verified answer is available and suggest only approved topics or nearby park staff.

3.5 THE SYSTEM SHALL NOT use Amazon Bedrock model knowledge, web search, another exhibit's content, or unapproved records as factual evidence.

3.6 WHEN Bedrock is unavailable, throttled, or times out, THE SYSTEM SHALL use deterministic local/edge ranking over the approved exhibit bundle or return the verified-unavailable response.

3.7 WHEN a Q&A response is assembled, THE SYSTEM SHALL reject it unless every factual fragment exactly matches an approved display variant and every non-factual wrapper is on the reviewed allowlist.

3.8 WHEN a safe follow-up question is accepted, THE SYSTEM SHALL emit one idempotent `FOLLOW_UP_ACCEPTED` signal without persisting unnecessary raw question text.

## 4. One behavioral question per animal

**User story:** As a guest, I want a playful question connected to something real about the animal.

### Acceptance criteria

4.1 WHEN an exhibit is first opened, THE SYSTEM SHALL present exactly one active curator-approved behavioral question associated with that animal and content version.

4.2 WHEN the question is shown, THE SYSTEM SHALL first present its linked approved learning fact and then a short, non-judgmental choice about the guest's preference or behavior.

4.3 WHEN the guest selects an answer, THE SYSTEM SHALL emit the approved `optionId` and mapping version to the Trait Engine without exposing trait weights in the UI.

4.4 WHEN a guest changes an answer during the active session, THE SYSTEM SHALL preserve one current answer per exhibit and cause the profile to be recomputed idempotently.

4.5 THE SYSTEM SHALL NOT generate behavioral questions, answer options, or option-to-trait mappings at runtime.

4.6 WHEN an exhibit is revisited, THE SYSTEM SHALL show the existing answer and SHALL NOT count the exhibit or answer twice.

## 5. Inclusive tone and depth

**User story:** As any guest, I want clear content that is safe by default and can offer more depth without requiring age disclosure.

### Acceptance criteria

5.1 WHEN no preference is supplied, THE SYSTEM SHALL use concise, family-safe `GENERAL` variants and SHALL NOT require an age.

5.2 WHEN a guest selects `ENTHUSIAST`, THE SYSTEM SHALL use only approved enthusiast variants while preserving all child-safety and factuality rules.

5.3 WHEN a technical term appears, THE SYSTEM SHALL include an approved plain-language explanation or omit the term.

5.4 THE SYSTEM SHALL NOT infer age, reading level, protected characteristics, or sensitive traits from question text or interaction patterns.

## 6. Safety and moderation

### Acceptance criteria

6.1 WHEN input safety classification marks a prompt unsafe or out of scope, THE SYSTEM SHALL give a brief family-safe boundary and redirect to approved animal content without echoing harmful text.

6.2 WHEN a question concerns immediate park safety, THE SYSTEM SHALL show only approved park guidance and a staff-contact direction.

6.3 THE SYSTEM SHALL NOT encourage touching, feeding, approaching, calling to, startling, or crossing barriers toward an animal.

6.4 WHEN predation, injury, mating, death, or conservation threats are discussed, THE SYSTEM SHALL use only approved non-graphic general wording unless the guest deliberately opens an approved deeper explanation.

## 7. Authentication, privacy, and expiry

### Acceptance criteria

7.1 WHEN the guest chooses guest access, THE SYSTEM SHALL create an anonymous signed session without collecting a name, email, social handle, or precise location.

7.2 WHEN eligible Instagram sign-in is enabled, THE SYSTEM SHALL use the minimum approved OAuth scopes, keep provider tokens off the client, and provide no profiling advantage over guest access.

7.3 IF Instagram login is unavailable, ineligible, denied, or fails, THE SYSTEM SHALL offer immediate guest continuation without data loss.

7.4 WHEN server time reaches `expiresAt`, THE SYSTEM SHALL reject all state reads and writes and SHALL NOT return chat history, profile data, or trail data even if physical TTL deletion is pending.

7.5 THE SYSTEM SHALL NOT retain raw question text in long-lived analytics; operational logs SHALL be redacted and expire under the approved policy.

## 8. Offline and low-connectivity behavior

### Acceptance criteria

8.1 WHEN the guest enters while online, THE SYSTEM SHALL cache the app shell, pilot exhibit manifest, approved short facts, questions, answer options, and safe fallback messages.

8.2 WHEN connectivity is lost after caching, THE SYSTEM SHALL open scanned pilot exhibits, show cached approved content, accept one answer, and queue idempotent events in IndexedDB.

8.3 WHEN offline Q&A cannot confidently match cached approved content, THE SYSTEM SHALL return the verified-unavailable response rather than invent an answer.

8.4 WHEN connectivity returns before expiry, THE SYSTEM SHALL synchronize queued events in original occurrence order and reconcile the server's canonical state.

8.5 IF a guest has never loaded the app and has no connectivity, THE SYSTEM SHALL clearly indicate that first-time loading cannot be guaranteed rather than presenting an incomplete animal experience.

## 9. Accessibility, performance, and localization readiness

### Acceptance criteria

9.1 THE SYSTEM SHALL meet WCAG 2.2 AA for keyboard access, focus order, contrast, text scaling, status announcements, reduced motion, and touch-target sizing.

9.2 THE SYSTEM SHALL NOT require audio, camera permission, PWA installation, or social login to complete Companion Chat.

9.3 UNDER the pilot load envelope of 1,000 active sessions, 100 requests/second sustained, and 300 requests/second burst, THE SYSTEM SHALL preserve correctness and keep cached/static interactions at p95 under 2 seconds and online Q&A at p95 under 5 seconds, subject to provisioned Bedrock quota.

9.4 WHEN guest-facing content is rendered, THE SYSTEM SHALL resolve it through locale keys and locale-tagged content records even though MVP supports only `en`.

9.5 THE SYSTEM SHALL exclude Polly from the MVP runtime and SHALL NOT expose voice controls.