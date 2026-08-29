import { type ExhibitContentBundle, type LocalizedText } from './companion-chat.js';
import { type ContentCompatibilityExpectation } from './content-versioning.js';
import { type ExplicitDepthPreference } from './depth-mode.js';
import { type CanonicalCompanionState, type CompanionChatEvent, type EventApplyResult } from './event-ingestion.js';
import type { CompanionChatOfflineStorage } from './offline-storage.js';
import { type RetrievalCandidate, type RetrievalThresholds } from './retrieval.js';
export interface OfflineCuratedLookupInput {
    readonly question: string;
    readonly bundle: ExhibitContentBundle;
    readonly expectation: ContentCompatibilityExpectation;
    readonly thresholds: RetrievalThresholds;
    /** The online direct threshold for this exact content version. */
    readonly onlineDirectThreshold: number;
    readonly preference?: ExplicitDepthPreference;
    readonly deliberateSensitiveDepthRequest?: boolean;
}
export type OfflineCuratedLookupResult = {
    readonly mode: 'DIRECT' | 'CLOSEST';
    readonly factId: string;
    readonly score: number;
    readonly variant: 'general' | 'enthusiast';
    readonly text: LocalizedText;
    readonly candidates: readonly RetrievalCandidate[];
} | {
    readonly mode: 'UNAVAILABLE';
    readonly candidates: readonly RetrievalCandidate[];
};
/** Deterministic cached lookup; this path has no model or network dependency. */
export declare function lookupCachedApprovedContent(input: OfflineCuratedLookupInput): OfflineCuratedLookupResult;
interface SyncOutbox extends Pick<CompanionChatOfflineStorage, 'listQueuedEvents' | 'removeQueuedEvents'> {
}
export interface CompanionEventSyncTransport {
    ingest(locator: string, event: CompanionChatEvent): Promise<EventApplyResult>;
}
export interface SynchronizeCompanionEventsInput {
    readonly locator: string;
    readonly sessionId: string;
    readonly expiresAt: string;
    readonly expectation: Omit<ContentCompatibilityExpectation, 'exhibitId'>;
}
export interface CompanionSyncResult {
    readonly synchronizedEventIds: readonly string[];
    readonly canonicalState?: CanonicalCompanionState;
}
export declare class OfflineSynchronizationError extends Error {
    readonly issue: 'SESSION_EXPIRED' | 'SESSION_MISMATCH' | 'EVENT_AFTER_EXPIRY';
    constructor(issue: 'SESSION_EXPIRED' | 'SESSION_MISMATCH' | 'EVENT_AFTER_EXPIRY', message: string);
}
/** Replays one event at a time in occurrence order and reconciles to server canonical state. */
export declare class CompanionOfflineSyncEngine {
    #private;
    private readonly outbox;
    private readonly transport;
    constructor(outbox: SyncOutbox, transport: CompanionEventSyncTransport, now?: () => Date);
    synchronize(input: SynchronizeCompanionEventsInput): Promise<CompanionSyncResult>;
}
export {};
//# sourceMappingURL=offline-sync.d.ts.map