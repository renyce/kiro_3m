import type { ProfileConsentRecord } from './consent.js';
import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import type { CompleteInstagramOAuthInput, InstagramOAuthAdapter, InstagramOAuthOutcome } from './oauth.js';
import { type AnonymousSession, type AnonymousSessionAccess, type AnonymousSessionService } from './session.js';
export interface BrowserSessionLocatorStore {
    read(): Promise<string | undefined>;
    write(locator: string): Promise<void>;
}
/** Reuses the signed locator in one browser storage context. */
export declare class ActiveBrowserSessionService {
    #private;
    private readonly sessions;
    private readonly locators;
    constructor(sessions: AnonymousSessionService, locators: BrowserSessionLocatorStore);
    resolve(): Promise<AnonymousSessionAccess>;
}
export interface SessionAnswerSnapshot {
    readonly exhibitId: string;
    readonly questionId: string;
    readonly optionId: string;
    readonly traitMappingVersion: string;
}
export interface InstagramSessionLink {
    readonly provider: 'INSTAGRAM';
    readonly providerSubjectSurrogate: string;
    readonly scopes: readonly string[];
    readonly linkedAt: string;
}
export interface LinkableSessionSnapshot {
    readonly session: AnonymousSession;
    readonly consent?: ProfileConsentRecord;
    readonly visits: readonly string[];
    readonly answers: readonly SessionAnswerSnapshot[];
    readonly trail: readonly string[];
    readonly instagram?: InstagramSessionLink;
}
export interface SessionLinkTransaction {
    readonly transactionId: string;
    readonly before: LinkableSessionSnapshot;
    readonly after: LinkableSessionSnapshot;
}
export type SessionLinkTransactionResult = {
    readonly committed: true;
    readonly transaction: SessionLinkTransaction;
} | {
    readonly committed: false;
    readonly reason: 'CONDITION_FAILED' | 'SESSION_EXPIRED';
};
/**
 * Implemented as one conditional DynamoDB transaction. A resolved commit must
 * update only Instagram fields while checking the immutable session snapshot
 * and `serverNow < expectedExpiresAt`. A rejection performs no write; a thrown
 * error must mean the adapter can prove no transaction committed.
 */
export interface SessionLinkTransactionRepository {
    linkInstagramAtomically(input: {
        readonly session: AnonymousSession;
        readonly expectedCreatedAt: string;
        readonly expectedExpiresAt: string;
        readonly providerSubjectSurrogate: string;
        readonly scopes: readonly string[];
        readonly linkedAt: string;
        readonly serverNow: string;
    }): Promise<SessionLinkTransactionResult>;
    /** Idempotently restores the before image and reports confirmed completion. */
    rollback(transactionId: string): Promise<boolean>;
}
/** Cleanup must be completed or durably queued before this resolves. */
export interface ProviderTokenRollback {
    removeOrQueueInstagramToken(input: {
        readonly sessionId: string;
        readonly providerSubjectSurrogate: string;
    }): Promise<'REMOVED' | 'QUEUED_FOR_RETRY'>;
}
export declare class SessionLinkRecoveryError extends Error {
    constructor(message: string);
}
export type InstagramSessionLinkOutcome = {
    readonly linked: true;
    readonly sessionId: string;
    readonly providerSubjectSurrogate: string;
    readonly grantedScopes: readonly string[];
} | Extract<InstagramOAuthOutcome, {
    readonly linked: false;
}> | {
    readonly linked: false;
    readonly sessionId: string;
    readonly continueAsGuest: true;
    readonly reason: 'LINK_TRANSACTION_FAILED' | 'PRESERVATION_VIOLATION';
};
/** Atomically upgrades the existing guest state and fails closed on uncertain recovery. */
export declare class InstagramSessionLinkService {
    private readonly expiry;
    private readonly oauth;
    private readonly transactions;
    private readonly tokenRollback;
    private readonly now;
    constructor(expiry: SessionExpiryMiddleware, oauth: InstagramOAuthAdapter, transactions: SessionLinkTransactionRepository, tokenRollback: ProviderTokenRollback, now?: () => Date);
    link(locator: string, callback: Omit<CompleteInstagramOAuthInput, 'session'>): Promise<InstagramSessionLinkOutcome>;
    private expired;
    private rollbackAndCompensate;
    private compensate;
}
//# sourceMappingURL=session-linking.d.ts.map