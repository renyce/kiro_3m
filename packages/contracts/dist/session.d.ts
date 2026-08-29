import { z } from 'zod';
export declare const SESSION_LIFETIME_HOURS = 48;
export declare const SESSION_LIFETIME_MS: number;
export declare const SessionIdSchema: z.ZodString;
export type SessionId = z.infer<typeof SessionIdSchema>;
/**
 * Anonymous sessions deliberately contain no name, email, social handle,
 * precise location, consent, OAuth, or route state.
 */
export declare const AnonymousSessionSchema: z.ZodReadonly<z.ZodObject<{
    sessionId: z.ZodString;
    kind: z.ZodLiteral<"ANONYMOUS">;
    createdAt: z.ZodISODateTime;
    expiresAt: z.ZodISODateTime;
    ttlEpochSeconds: z.ZodNumber;
}, z.core.$strict>>;
export type AnonymousSession = z.infer<typeof AnonymousSessionSchema>;
export interface ServerClock {
    now(): Date;
}
export interface SessionIdGenerator {
    generate(): SessionId;
}
export declare const systemClock: ServerClock;
export declare const secureSessionIdGenerator: SessionIdGenerator;
/** Creates expiry from trusted server time; callers cannot supply expiresAt. */
export declare function createAnonymousSession(clock?: ServerClock, idGenerator?: SessionIdGenerator): AnonymousSession;
export declare function isSessionActive(session: AnonymousSession, serverNow: Date): boolean;
export declare class SessionExpiredError extends Error {
    constructor();
}
export declare function assertSessionActive(session: AnonymousSession, serverNow: Date): void;
/**
 * DynamoDB uses the TTL field only for eventual physical cleanup. Consumers
 * must call assertSessionActive before returning or mutating guest state.
 */
export interface DynamoDbSessionItem {
    readonly pk: string;
    readonly sk: 'SESSION';
    readonly entityType: 'ANONYMOUS_SESSION';
    readonly sessionId: SessionId;
    readonly createdAt: string;
    readonly expiresAt: string;
    readonly ttlEpochSeconds: number;
}
export interface DynamoDbSessionKey {
    readonly pk: string;
    readonly sk: 'SESSION';
}
/** Minimal SDK-independent boundary implemented by the later DynamoDB adapter. */
export interface DynamoDbSessionPersistence {
    putIfAbsent(item: DynamoDbSessionItem): Promise<boolean>;
    get(key: DynamoDbSessionKey): Promise<unknown | undefined>;
}
export interface AnonymousSessionRepository {
    create(session: AnonymousSession): Promise<void>;
    getById(sessionId: SessionId): Promise<AnonymousSession | undefined>;
}
export declare class SessionAlreadyExistsError extends Error {
    constructor(sessionId: SessionId);
}
export declare function sessionPartitionKey(sessionId: SessionId): string;
export declare function toDynamoDbSessionItem(session: AnonymousSession): DynamoDbSessionItem;
export declare function fromDynamoDbSessionItem(item: unknown): AnonymousSession;
export declare class DynamoDbAnonymousSessionRepository implements AnonymousSessionRepository {
    private readonly persistence;
    constructor(persistence: DynamoDbSessionPersistence);
    create(session: AnonymousSession): Promise<void>;
    getById(sessionId: SessionId): Promise<AnonymousSession | undefined>;
}
type LocatorSigningKey = string | Uint8Array;
export declare class SessionLocatorError extends Error {
    constructor();
}
export declare function signSessionLocator(sessionId: SessionId, signingKey: LocatorSigningKey): Promise<string>;
export declare function verifySessionLocator(locator: string, signingKey: LocatorSigningKey): Promise<SessionId>;
export declare class SessionNotFoundError extends Error {
    constructor();
}
export interface AnonymousSessionAccess {
    readonly session: AnonymousSession;
    readonly locator: string;
    readonly resumed: boolean;
}
/**
 * Owns the only paths that return an anonymous session. Existing state is
 * checked against server time before it is returned; an absent browser locator
 * creates a fresh guest session without device fingerprinting.
 */
export declare class AnonymousSessionService {
    private readonly repository;
    private readonly clock;
    private readonly idGenerator;
    private readonly signingKey;
    constructor(repository: AnonymousSessionRepository, signingKey: LocatorSigningKey, clock?: ServerClock, idGenerator?: SessionIdGenerator);
    resumeOrCreate(locator?: string): Promise<AnonymousSessionAccess>;
    requireActive(locator: string): Promise<AnonymousSession>;
}
export {};
//# sourceMappingURL=session.d.ts.map