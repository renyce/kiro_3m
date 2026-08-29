# Technical Direction

## Stack

- React + TypeScript mobile-first PWA, deployed as static assets through Amazon S3 and CloudFront.
- Amazon API Gateway HTTP APIs and AWS Lambda for stateless APIs.
- Amazon DynamoDB on-demand tables for curated manifests, sessions, events, profiles, trails, idempotency records, and share metadata.
- Amazon S3 for approved content bundles and short-lived generated share assets.
- Amazon Bedrock for input safety/intent classification and ranking or selection among approved content; it is not a factual source.
- Amazon Cognito or a small token broker for anonymous signed sessions and eligible social OAuth. Guest sessions remain the baseline.
- Amazon CloudWatch/X-Ray for redacted logs, metrics, tracing, alarms, and load visibility.

## AWS service placement requested by the product

- **Bedrock:** constrained intent and retrieval orchestration in Companion Chat. All displayed animal facts still come verbatim from approved variants. Bedrock is optional in low-connectivity mode.
- **DynamoDB:** operational source for 48-hour sessions and all three feature states; on-demand capacity supports bursty exhibit traffic. Curated bundles may be exported to S3/CloudFront for efficient client caching.
- **Rekognition:** not used to identify animals. It is optional for moderation of guest-uploaded photobooth images before server-hosted sharing. If cards are rendered locally and shared through the Web Share API, do not upload the photo and do not invoke Rekognition.
- **Polly:** intentionally out of MVP because the confirmed experience has no voice. Preserve text/content boundaries so narration could be added later without changing factual provenance.

## Shared contracts

All write commands carry `sessionId`, `eventId`, `occurredAt`, `contentVersion`, and `schemaVersion`. APIs are idempotent by `(sessionId,eventId)`. Server time controls expiry. Every response has `requestId`, `expiresAt`, and `syncStatus` where relevant.

A session has `createdAt` and immutable `expiresAt = createdAt + 48 hours`. Every read and mutation checks `expiresAt` before touching or returning guest state. DynamoDB TTL and S3 lifecycle are cleanup mechanisms, not authorization controls. Public or signed asset URLs may never outlive `expiresAt`.

Use an IndexedDB outbox for offline events. The client applies the same versioned deterministic scoring package for an offline preview; the server recomputes the canonical result after synchronization. Manifest versions prevent mixing incompatible content, question mappings, and animal vectors.

## Load envelope and resilience

Design the pilot for 1,000 concurrently active sessions, 100 API requests/second sustained for 15 minutes, and a 300 requests/second one-minute scan burst. Static and cached exhibit interactions should achieve p95 under 2 seconds on a representative mobile connection; online chat responses should achieve p95 under 5 seconds, subject to Bedrock quota. Validate these figures with load tests before launch and revise them from measured park attendance.

Use DynamoDB on-demand capacity, Lambda concurrency controls, API throttles, Bedrock quota alarms, exponential backoff with jitter, circuit breakers, and cached approved fallback content. Degradation order is: cached exhibit experience and event capture remain available; Bedrock ranking falls back to local curated search; social login falls back to guest; server card upload falls back to on-device download.

## Instagram constraint

Meta's current official Instagram Platform documentation focuses login and publishing capabilities on eligible professional accounts and app-review scopes, so "Continue with Instagram" and direct publishing require a feasibility gate. Do not block launch or guest sharing on this integration. The universal MVP share path is a generated 1080x1920 asset plus the browser/device share sheet; the guest completes posting in Instagram.

Sources: [Instagram Platform overview](https://developers.facebook.com/docs/instagram-platform/), [Instagram API with Facebook Login overview](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/overview/), and [Content Publishing](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/content-publishing). Content was rephrased for compliance with licensing restrictions.