# Memory Trail Design

## Overview

Memory Trail is an event-derived React feature. It projects one entry per visited exhibit, references approved content rather than copying arbitrary prose, consumes the Trait Engine's minimal `RevealProjection`, and renders share assets locally by default. Local rendering improves privacy, lowers infrastructure load, and keeps the core recap useful on patchy Wi-Fi.

## Architecture

```mermaid
flowchart LR
  Visit[EXHIBIT_OPENED / FACT_SAVED] --> API[API Gateway + Trail Lambda]
  API --> DDB[(DynamoDB trail projection)]
  Manifest[Approved content manifest] --> DDB
  Reveal[Trait Engine RevealProjection] --> DDB
  DDB --> PWA[React Memory Trail]
  CDN[S3 + CloudFront assets] --> PWA
  PWA --> Canvas[Local Canvas renderer]
  Canvas --> Share[Web Share API / download]
  Canvas -. optional consented upload .-> Upload[S3 quarantine]
  Upload -. optional .-> Rek[Rekognition moderation]
  Rek -. pass .-> Hosted[Expiring hosted asset]
```

The solid path is MVP. The dotted server-upload path is optional and disabled by default.

## Data contracts

```ts
interface TrailEntry {
  sessionId: string;
  exhibitId: string;
  animalId: string;
  firstVisitedAt: string;
  contentStatus: 'COMPLETE' | 'FACT_PENDING' | 'BADGE_PENDING' | 'CONTENT_PENDING';
  representativeFactId?: string;
  badgeAssetId?: string;
  contentVersion: string;
  schemaVersion: string;
  expiresAt: string;
}

interface TrailProjection {
  sessionId: string;
  entries: TrailEntry[]; // ordered by firstVisitedAt, tie by exhibitId
  distinctVisitCount: number;
  reveal?: RevealProjection;
  projectionVersion: number;
  expiresAt: string;
}

interface ShareTemplateManifest {
  templateId: string;
  animalId: string;
  locale: 'en';
  resultState: 'DEFINITIVE' | 'PRELIMINARY';
  format: 'STORY' | 'PHOTOBOOTH';
  width: number;
  height: number;
  safeArea: { top: number; right: number; bottom: number; left: number };
  backgroundAssetId: string;
  frameAssetId?: string;
  fontAssetIds: string[];
  textSlots: Array<{
    key: string;
    maxLines: number;
    maxCharacters: number;
    minFontSize: number;
  }>;
  contentVersion: string;
  integrityHash: string;
  status: 'APPROVED' | 'RETIRED';
}
```

`RevealProjection` is defined by the Trait Engine and contains no raw answers or scores. Trail display resolves `representativeFactId`, `badgeAssetId`, animal name, reveal lines, and alt text through the compatible approved content manifest. It fails closed on version or approval mismatch.

## Trail projection

On the first valid `EXHIBIT_OPENED`, the projector creates a conditional DynamoDB item keyed by `(sessionId, exhibitId)`. It always stores the exhibit and animal identity plus compatible content version. It stores the approved lead fact and badge IDs when available; otherwise it stores the corresponding pending `contentStatus` with those optional references absent. Repeated openings cannot create duplicates. `FACT_SAVED` can change `representativeFactId` only when the fact belongs to the same exhibit and compatible content version.

The ordered projection derives from `firstVisitedAt`; equal timestamps fall back to exhibit ID for deterministic client/server parity. A missing display asset leaves the visit marker intact with a content-pending state. The count toward reveal comes from the Trait Engine's validated distinct visit projection, not from rendered cards.

## Recap assembly

The recap endpoint returns IDs plus approved display records, not generated prose. The client shows:

- distinct visited animals in visit order;
- one badge and approved representative fact each;
- progress toward 10 visits;
- definitive, preliminary, in-progress, or unavailable result state;
- approved result disclaimer and reveal lines when supplied.

The recap remains valuable without a match. It does not expose profile internals or encourage rushing through exhibits.

## Story card rendering

MVP standard output is a 1080x1920 PNG. Each approved template defines a conservative safe area, initially 120 pixels left/right, 220 pixels top, and 300 pixels bottom, to reduce collision with common Story UI; these values require device/app review before launch.

Rendering pipeline:

1. Validate session expiry, manifest compatibility, result state, winning visited animal, template status, and every text/asset ID.
2. Load versioned CORS-safe images and fonts from CloudFront; verify integrity hashes where browser support allows.
3. Fit approved title, animal name, up to three reveal lines, park branding, and qualifier into bounded slots. Reject overflow instead of shrinking below the approved minimum.
4. Render an equivalent semantic HTML preview first.
5. Draw the deterministic layout to `OffscreenCanvas` where supported, otherwise Canvas on a non-blocking task.
6. Export a PNG `File`, strip avoidable metadata, and invoke `navigator.share({files})` when supported.
7. Fall back to a local download with concise instructions for adding it to an Instagram Story.

Browser share sheets do not guarantee direct Instagram Story placement. The UI promises a ready-to-post asset, not automated publishing. Instagram login is unnecessary.

## Photobooth rendering

The approved photobooth template uses the same result and factual fragments with an animal-themed transparent frame. The guest may:

- use a no-photo designed card;
- choose an existing image with a file picker; or
- grant camera permission at the moment of capture.

By default, image decoding, crop/position, frame composition, and export occur locally. No face analysis is needed. The UI supplies manual zoom/position controls, image orientation correction, and an accessible non-photo alternative. The app discards its in-memory image reference after export/navigation and does not place the source photo in IndexedDB.

A local downloaded copy can outlive the park session because it is controlled by the guest's device; the UI explains this before download. The park-hosted app, state, and URLs still stop working at 48 hours.

## Optional hosted-upload and Rekognition path

Only enable this path if product requirements later need a public/temporary link:

1. Obtain explicit consent describing upload, moderation, hosting, and deletion timing.
2. Issue a content-type/size-limited presigned upload to an isolated S3 quarantine prefix; URL expiry cannot exceed session expiry.
3. Invoke Amazon Rekognition **Content Moderation** only. Do not call face comparison, face collections, demographic, emotion, celebrity, or animal-label APIs.
4. Treat uncertain/error results as not approved for public hosting; preserve local-only sharing.
5. On pass, render/copy a derivative to an unguessable private S3 key and serve via a scoped CloudFront signed URL ending no later than session expiry.
6. Delete quarantine input immediately after processing and apply lifecycle cleanup to all objects. API authorization denies access after expiry regardless of object cleanup timing.

The park must review moderation thresholds and appeals behavior before enabling this path, especially for family photos. Rekognition is not needed for local MVP cards.

## Offline behavior

The service worker precaches badge thumbnails, fonts, Story templates, photobooth frames, and English labels referenced by the active pilot manifest. IndexedDB stores trail events and the ID-only local projection. Local rendering works from cached content and the local `RevealProjection` preview. If a required asset is absent, the app uses a separately approved minimal text template or waits for connectivity; it never replaces an animal asset with another animal.

On reconnect, the server deduplicates events, preserves earliest valid visit timestamps, returns its canonical projection, and checks input/output version hashes. Hosted links are unavailable offline; local download remains available.

## 48-hour lifecycle

Every API checks server time against immutable session `expiresAt`. DynamoDB trail entries, reveal links, upload records, and moderation records carry TTL. S3 presigned requests, CloudFront signed URLs, and lifecycle tags are bounded by the same expiry. A scheduled sweeper detects cleanup lag. Access denial is exact even though DynamoDB TTL and S3 lifecycle deletion are asynchronous.

The client clears IndexedDB and Cache Storage session-scoped state when it sees expiry. Immutable generic app assets may remain cached; guest trail data may not. Downloads and third-party posts are outside park control and are disclosed as such.

## AWS service responsibilities

- **DynamoDB:** canonical short-lived trail entries, projection, reveal reference, idempotency, upload/moderation/share metadata, and TTL.
- **S3/CloudFront:** immutable approved badges/templates/fonts and optional private expiring generated assets.
- **Rekognition:** optional Content Moderation for consented server-uploaded photos only; disabled for local rendering.
- **Bedrock:** no recap, reveal, or card prose role.
- **Polly:** no role because there is no voice.
- **Lambda/API Gateway:** trail projection, manifest validation, expiry authorization, and optional moderation orchestration.

## Capacity and resilience

Most reads are compact DynamoDB queries and most rendering is client-side. Use high-cardinality session partitions, DynamoDB on-demand mode, immutable CDN caching, API Gateway throttles, and Lambda concurrency alarms. Target p95 under 500 ms for trail APIs and p95 under 3 seconds for a cached standard card on the reference device matrix. If uploads or moderation saturate, disable that capability and retain local sharing.

## Privacy, safety, and accessibility

No share asset includes a session ID, social handle, exact time, raw answer, score, confidence, dwell signal, or follow-up count. Strip EXIF and avoid source-photo persistence. The visual preview has an equivalent semantic DOM view and approved alt text. Sharing is optional and uses neutral copy. Permission prompts are contextual and recoverable.

## Future localization

MVP publishes `en` only. Future locales require independently approved facts, reveal lines, labels, alt text, posting instructions, font subsets, line-break rules, templates or slot overrides, and screenshot review at target text expansion. Do not put English text directly into artwork unless a locale-specific asset is declared.

## Requirement traceability

- Trail capture/progress: 1.1–2.5
- Recap: 3.1–3.5
- Story and photobooth: 4.1–5.6
- Expiry/privacy: 6.1–6.5
- Offline: 7.1–7.5
- Accessibility/safety: 8.1–8.5
- Capacity/metrics: 9.1–9.5
- Localization/AWS boundaries: 10.1–10.5