import { ExhibitContentBundleSchema, } from './companion-chat.js';
import { assertContentCompatibility, } from './content-versioning.js';
import { selectApprovedFactVariant, resolveApprovedDepth, } from './depth-mode.js';
import { toCompanionChatEvent, } from './event-ingestion.js';
import { retrieveApprovedCandidates, } from './retrieval.js';
function validateOfflineThresholds(thresholds, onlineDirectThreshold) {
    if (!Number.isFinite(onlineDirectThreshold) || onlineDirectThreshold < 0 || onlineDirectThreshold > 1) {
        throw new RangeError('Online direct threshold must be between 0 and 1');
    }
    if (thresholds.direct < onlineDirectThreshold) {
        throw new RangeError('Offline direct threshold must not be lower than the online threshold');
    }
}
/** Deterministic cached lookup; this path has no model or network dependency. */
export function lookupCachedApprovedContent(input) {
    validateOfflineThresholds(input.thresholds, input.onlineDirectThreshold);
    const bundle = ExhibitContentBundleSchema.parse(input.bundle);
    assertContentCompatibility(bundle, input.expectation);
    if (bundle.status !== 'APPROVED' || bundle.retiredAt !== undefined) {
        return Object.freeze({ mode: 'UNAVAILABLE', candidates: Object.freeze([]) });
    }
    const retrieval = retrieveApprovedCandidates({
        question: input.question,
        bundle,
        thresholds: input.thresholds,
        scope: {
            manifestId: 'offline-cache',
            manifestPublishedAt: bundle.effectiveAt,
            schemaVersion: bundle.schemaVersion,
            exhibitId: bundle.exhibitId,
            animalId: bundle.animalId,
            contentVersion: bundle.contentVersion,
            locale: bundle.locale,
            bundleKey: `${bundle.contentVersion}/${bundle.locale}/${bundle.exhibitId}`,
            profileContributionEnabled: true,
        },
    });
    if (retrieval.classification === 'UNAVAILABLE' || retrieval.selectedFactId === undefined) {
        return Object.freeze({
            mode: 'UNAVAILABLE',
            candidates: Object.freeze([...retrieval.candidates]),
        });
    }
    const fact = bundle.facts.find((candidate) => candidate.factId === retrieval.selectedFactId);
    if (fact?.status !== 'APPROVED') {
        return Object.freeze({ mode: 'UNAVAILABLE', candidates: Object.freeze([...retrieval.candidates]) });
    }
    const depth = resolveApprovedDepth({
        ...(input.preference === undefined ? {} : { preference: input.preference }),
        ...(input.deliberateSensitiveDepthRequest === undefined
            ? {}
            : { deliberateSensitiveDepthRequest: input.deliberateSensitiveDepthRequest }),
    });
    const selected = selectApprovedFactVariant(fact, depth);
    return Object.freeze({
        mode: retrieval.classification,
        factId: fact.factId,
        score: retrieval.candidates[0]?.score ?? 0,
        variant: selected.variant,
        text: selected.text,
        candidates: Object.freeze([...retrieval.candidates]),
    });
}
export class OfflineSynchronizationError extends Error {
    issue;
    constructor(issue, message) {
        super(message);
        this.issue = issue;
        this.name = 'OfflineSynchronizationError';
    }
}
function occurrenceOrder(left, right) {
    return (Date.parse(left.occurredAt) - Date.parse(right.occurredAt) ||
        left.localSequence - right.localSequence ||
        left.eventId.localeCompare(right.eventId));
}
/** Replays one event at a time in occurrence order and reconciles to server canonical state. */
export class CompanionOfflineSyncEngine {
    outbox;
    transport;
    #now;
    constructor(outbox, transport, now = () => new Date()) {
        this.outbox = outbox;
        this.transport = transport;
        this.#now = now;
    }
    async synchronize(input) {
        const expiresAt = Date.parse(input.expiresAt);
        this.#assertActive(expiresAt);
        const queued = [...(await this.outbox.listQueuedEvents(input.sessionId))].sort(occurrenceOrder);
        const synchronizedEventIds = [];
        let canonicalState;
        for (const queuedEvent of queued) {
            // A long replay must not start another write after the exact cutoff.
            this.#assertActive(expiresAt);
            if (queuedEvent.sessionId !== input.sessionId) {
                throw new OfflineSynchronizationError('SESSION_MISMATCH', 'Queued event belongs to another session');
            }
            if (Date.parse(queuedEvent.occurredAt) >= expiresAt) {
                throw new OfflineSynchronizationError('EVENT_AFTER_EXPIRY', 'Queued event occurred after expiry');
            }
            assertContentCompatibility(queuedEvent, {
                ...input.expectation,
                exhibitId: queuedEvent.exhibitId,
            });
            const event = toCompanionChatEvent(queuedEvent);
            const result = await this.transport.ingest(input.locator, event);
            // Never expose canonical profile state or acknowledge an event once the
            // observed session boundary has been reached.
            this.#assertActive(expiresAt);
            canonicalState = result.state;
            synchronizedEventIds.push(event.eventId);
            await this.outbox.removeQueuedEvents(input.sessionId, [event.eventId]);
        }
        this.#assertActive(expiresAt);
        return Object.freeze({
            synchronizedEventIds: Object.freeze(synchronizedEventIds),
            ...(canonicalState === undefined ? {} : { canonicalState }),
        });
    }
    #assertActive(expiresAt) {
        if (!Number.isFinite(expiresAt) || this.#now().getTime() >= expiresAt) {
            throw new OfflineSynchronizationError('SESSION_EXPIRED', 'Expired sessions cannot synchronize');
        }
    }
}
//# sourceMappingURL=offline-sync.js.map