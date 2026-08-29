import { z } from 'zod';
export declare const COMPANION_CHAT_OFFLINE_DATABASE_NAME = "companion-chat-offline";
export declare const COMPANION_CHAT_OFFLINE_DATABASE_VERSION = 1;
export declare const OFFLINE_STORE_NAMES: {
    readonly answers: 'currentAnswers';
    readonly outbox: 'eventOutbox';
    readonly metadata: 'metadata';
};
/** UUIDv7 is both an idempotency key and a time-sortable event identifier. */
export declare const UuidV7Schema: z.ZodUUID;
export type UuidV7 = z.infer<typeof UuidV7Schema>;
export declare const OfflineEventTypeSchema: z.ZodEnum<{
    BEHAVIOR_ANSWER_SET: "BEHAVIOR_ANSWER_SET";
    EXHIBIT_OPENED: "EXHIBIT_OPENED";
    FOLLOW_UP_ACCEPTED: "FOLLOW_UP_ACCEPTED";
}>;
export type OfflineEventType = z.infer<typeof OfflineEventTypeSchema>;
/**
 * Compound IndexedDB key. Including the session prevents a restored or newly
 * created session from inheriting another session's answer in the same browser.
 */
export type CurrentAnswerKey = [sessionId: string, exhibitId: string];
export declare function createCurrentAnswerKey(sessionId: string, exhibitId: string): CurrentAnswerKey;
export declare const CurrentAnswerInputSchema: z.ZodObject<{
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    questionId: z.ZodString;
    optionId: z.ZodString;
    traitMappingVersion: z.ZodString;
    occurredAt: z.ZodISODateTime;
}, z.core.$strict>;
export type CurrentAnswerInput = z.infer<typeof CurrentAnswerInputSchema>;
export declare const CurrentAnswerRecordSchema: z.ZodObject<{
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    questionId: z.ZodString;
    optionId: z.ZodString;
    traitMappingVersion: z.ZodString;
    occurredAt: z.ZodISODateTime;
    eventId: z.ZodUUID;
    localSequence: z.ZodNumber;
}, z.core.$strict>;
export type CurrentAnswerRecord = z.infer<typeof CurrentAnswerRecordSchema>;
export declare const OutboxEventDraftSchema: z.ZodObject<{
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventId: z.ZodUUID;
    eventType: z.ZodEnum<{
        BEHAVIOR_ANSWER_SET: "BEHAVIOR_ANSWER_SET";
        EXHIBIT_OPENED: "EXHIBIT_OPENED";
        FOLLOW_UP_ACCEPTED: "FOLLOW_UP_ACCEPTED";
    }>;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    payload: z.ZodRecord<z.ZodString, z.ZodUnion<readonly [z.ZodString, z.ZodNumber, z.ZodBoolean, z.ZodNull]>>;
}, z.core.$strict>;
export type OutboxEventDraft = z.infer<typeof OutboxEventDraftSchema>;
export declare const QueuedOutboxEventSchema: z.ZodObject<{
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    eventId: z.ZodUUID;
    eventType: z.ZodEnum<{
        BEHAVIOR_ANSWER_SET: "BEHAVIOR_ANSWER_SET";
        EXHIBIT_OPENED: "EXHIBIT_OPENED";
        FOLLOW_UP_ACCEPTED: "FOLLOW_UP_ACCEPTED";
    }>;
    sessionId: z.ZodString;
    exhibitId: z.ZodString;
    occurredAt: z.ZodISODateTime;
    payload: z.ZodRecord<z.ZodString, z.ZodUnion<readonly [z.ZodString, z.ZodNumber, z.ZodBoolean, z.ZodNull]>>;
    localSequence: z.ZodNumber;
    enqueuedAt: z.ZodISODateTime;
}, z.core.$strict>;
export type QueuedOutboxEvent = z.infer<typeof QueuedOutboxEventSchema>;
export interface CreateOutboxEventInput {
    readonly eventType: OfflineEventType;
    readonly sessionId: string;
    readonly exhibitId: string;
    readonly occurredAt: string;
    readonly payload?: Readonly<Record<string, string | number | boolean | null>>;
    readonly schemaVersion: string;
    readonly contentVersion: string;
    readonly locale: 'en';
}
export interface UuidV7Options {
    readonly now?: number;
    readonly crypto?: Pick<Crypto, 'getRandomValues'>;
}
/** Creates a standards-shaped UUIDv7 without relying on a network or package API. */
export declare function createUuidV7(options?: UuidV7Options): UuidV7;
export declare function createOutboxEvent(input: CreateOutboxEventInput, options?: UuidV7Options): OutboxEventDraft;
export declare class OutboxEventCollisionError extends Error {
    readonly eventId: string;
    constructor(eventId: string);
}
export interface CompanionChatOfflineStorageOptions {
    readonly indexedDB?: IDBFactory;
    readonly databaseName?: string;
    readonly now?: () => Date;
}
export interface SavedAnswerAndEvent {
    readonly answer: CurrentAnswerRecord;
    readonly event: QueuedOutboxEvent;
}
/**
 * Native IndexedDB repository for the one-answer projection and ordered event
 * outbox. All writes that change an answer also enqueue its event atomically.
 */
export declare class CompanionChatOfflineStorage {
    #private;
    constructor(options?: CompanionChatOfflineStorageOptions);
    getCurrentAnswer(sessionId: string, exhibitId: string): Promise<CurrentAnswerRecord | undefined>;
    saveCurrentAnswer(answerInput: CurrentAnswerInput, eventDraft: OutboxEventDraft): Promise<SavedAnswerAndEvent>;
    enqueueEvent(eventDraft: OutboxEventDraft): Promise<QueuedOutboxEvent>;
    listQueuedEvents(sessionId: string): Promise<QueuedOutboxEvent[]>;
    removeQueuedEvents(sessionId: string, eventIds: readonly string[]): Promise<void>;
    /** Atomically removes every IndexedDB record owned by one expired session. */
    clearSession(sessionId: string): Promise<void>;
    close(): Promise<void>;
}
//# sourceMappingURL=offline-storage.d.ts.map