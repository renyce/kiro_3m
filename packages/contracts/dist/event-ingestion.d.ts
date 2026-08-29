import { z } from 'zod';
import { type ExhibitContentBundle } from './companion-chat.js';
import { type ContentCompatibilityExpectation } from './content-versioning.js';
import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import { type CompanionChatOfflineStorage, type OutboxEventDraft, type QueuedOutboxEvent, type UuidV7Options } from './offline-storage.js';
import { type ServerClock } from './session.js';
export declare const ExhibitOpenedEventSchema: z.ZodReadonly<z.ZodObject<{
    eventId: z.ZodUUID;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventType: z.ZodLiteral<"EXHIBIT_OPENED">;
    payload: z.ZodObject<{}, z.core.$strict>;
}, z.core.$strict>>;
export declare const BehaviorAnswerSetEventSchema: z.ZodReadonly<z.ZodObject<{
    eventId: z.ZodUUID;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventType: z.ZodLiteral<"BEHAVIOR_ANSWER_SET">;
    payload: z.ZodObject<{
        questionId: z.ZodString;
        optionId: z.ZodString;
        traitMappingVersion: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>>;
/** Deliberately carries no raw question text. */
export declare const FollowUpAcceptedEventSchema: z.ZodReadonly<z.ZodObject<{
    eventId: z.ZodUUID;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventType: z.ZodLiteral<"FOLLOW_UP_ACCEPTED">;
    payload: z.ZodObject<{}, z.core.$strict>;
}, z.core.$strict>>;
export declare const CompanionChatEventSchema: z.ZodDiscriminatedUnion<[z.ZodReadonly<z.ZodObject<{
    eventId: z.ZodUUID;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventType: z.ZodLiteral<"EXHIBIT_OPENED">;
    payload: z.ZodObject<{}, z.core.$strict>;
}, z.core.$strict>>, z.ZodReadonly<z.ZodObject<{
    eventId: z.ZodUUID;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventType: z.ZodLiteral<"BEHAVIOR_ANSWER_SET">;
    payload: z.ZodObject<{
        questionId: z.ZodString;
        optionId: z.ZodString;
        traitMappingVersion: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>>, z.ZodReadonly<z.ZodObject<{
    eventId: z.ZodUUID;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventType: z.ZodLiteral<"FOLLOW_UP_ACCEPTED">;
    payload: z.ZodObject<{}, z.core.$strict>;
}, z.core.$strict>>], "eventType">;
export type CompanionChatEvent = z.infer<typeof CompanionChatEventSchema>;
export interface CanonicalAnswer {
    readonly exhibitId: string;
    readonly questionId: string;
    readonly optionId: string;
    readonly traitMappingVersion: string;
    readonly occurredAt: string;
    readonly receivedAt: string;
    readonly eventId: string;
}
export interface CanonicalCompanionState {
    readonly sessionId: string;
    readonly visitedExhibitIds: readonly string[];
    readonly answers: readonly CanonicalAnswer[];
    readonly acceptedFollowUpCount: number;
}
export type EventApplyResult = {
    readonly status: 'APPLIED';
    readonly answerProjectionChanged: boolean;
    readonly state: CanonicalCompanionState;
} | {
    readonly status: 'DUPLICATE';
    readonly answerProjectionChanged: false;
    readonly state: CanonicalCompanionState;
};
export interface CompanionEventRepository {
    /** Atomically checks repository server time against expiresAt in the committing transaction. */
    applyIfSessionActive(input: {
        readonly event: CompanionChatEvent;
        readonly receivedAt: string;
        readonly expiresAt: string;
    }): Promise<EventApplyResult | undefined>;
}
export interface EventContentRepository {
    loadApprovedBundle(input: {
        readonly exhibitId: string;
        readonly contentVersion: string;
        readonly locale: 'en';
    }): Promise<ExhibitContentBundle | undefined>;
}
export interface TraitProjectionRecomputer {
    /** Must conditionally reject when repository server time is at or after expiresAt. */
    recomputeIfSessionActive(input: {
        readonly sessionId: string;
        readonly answers: readonly CanonicalAnswer[];
        readonly expiresAt: string;
    }): Promise<boolean>;
}
export declare class EventIngestionError extends Error {
    readonly issue: 'SESSION_MISMATCH' | 'EVENT_AFTER_EXPIRY' | 'CONTENT_UNAVAILABLE' | 'UNAPPROVED_ANSWER' | 'IDEMPOTENCY_COLLISION';
    constructor(issue: 'SESSION_MISMATCH' | 'EVENT_AFTER_EXPIRY' | 'CONTENT_UNAVAILABLE' | 'UNAPPROVED_ANSWER' | 'IDEMPOTENCY_COLLISION', message: string);
}
/** Reference repository semantics; a DynamoDB adapter can implement the same atomic boundary. */
export declare class InMemoryCompanionEventRepository implements CompanionEventRepository {
    #private;
    private readonly clock;
    private readonly beforeCommit?;
    constructor(clock?: ServerClock, beforeCommit?: (() => void) | undefined);
    applyIfSessionActive(input: {
        readonly event: CompanionChatEvent;
        readonly receivedAt: string;
        readonly expiresAt: string;
    }): Promise<EventApplyResult | undefined>;
    get appliedEventCount(): number;
}
export declare class CompanionEventIngestionService {
    private readonly expiry;
    private readonly content;
    private readonly events;
    private readonly traits;
    private readonly clock;
    constructor(expiry: SessionExpiryMiddleware, content: EventContentRepository, events: CompanionEventRepository, traits: TraitProjectionRecomputer, clock?: ServerClock);
    ingest(locator: string, input: unknown): Promise<EventApplyResult>;
}
interface ClientEventStorage extends Pick<CompanionChatOfflineStorage, 'enqueueEvent' | 'saveCurrentAnswer'> {
}
export interface CompanionChatClientEventEmitterOptions {
    readonly sessionId: string;
    readonly storage: ClientEventStorage;
    readonly now?: () => Date;
    readonly uuid?: Omit<UuidV7Options, 'now'>;
}
/** Emits only approved identifiers; accepted follow-ups never include question text. */
export declare class CompanionChatClientEventEmitter {
    #private;
    private readonly options;
    constructor(options: CompanionChatClientEventEmitterOptions);
    emitExhibitOpened(bundle: ExhibitContentBundle): Promise<QueuedOutboxEvent>;
    emitBehaviorAnswerSet(bundleInput: ExhibitContentBundle, optionId: string): Promise<QueuedOutboxEvent>;
    emitFollowUpAccepted(bundle: ExhibitContentBundle): Promise<QueuedOutboxEvent>;
}
export declare function toCompanionChatEvent(event: OutboxEventDraft | QueuedOutboxEvent): CompanionChatEvent;
export declare function compatibilityExpectationForBundle(bundle: ExhibitContentBundle): ContentCompatibilityExpectation;
export {};
//# sourceMappingURL=event-ingestion.d.ts.map