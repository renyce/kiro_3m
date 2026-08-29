import type { CompanionChatOfflineStorage } from './offline-storage.js';
export declare const COMPANION_CHAT_SESSION_STATE_ENTITIES: readonly ["SESSION", "CONSENT", "VISIT", "EVENT", "ANSWER_PROJECTION", "CHAT_HISTORY", "TRAIL", "OAUTH_TOKEN"];
export type CompanionChatSessionStateEntity = (typeof COMPANION_CHAT_SESSION_STATE_ENTITIES)[number];
export interface CompanionChatLifecycleConfiguration {
    readonly dynamoDbTtlEnabled: boolean;
    readonly dynamoDbTtlAttribute: string;
    readonly stateEntitiesUsingImmutableSessionExpiry: readonly CompanionChatSessionStateEntity[];
    readonly providerTokensDeletedAtOrBeforeExpiry: boolean;
    readonly physicalDeletionGrantsAccess: boolean;
    readonly serverAuthorizationRule: 'NOW_STRICTLY_BEFORE_EXPIRES_AT';
    readonly clientStoresClearedOnObservedExpiry: readonly string[];
}
export interface LifecycleAuditResult {
    readonly compliant: boolean;
    readonly violations: readonly string[];
}
/** Required deployment values, not evidence that a deployment is compliant. */
export declare const COMPANION_CHAT_LIFECYCLE_CONFIGURATION: CompanionChatLifecycleConfiguration;
export declare function auditCompanionChatLifecycleConfiguration(configuration: CompanionChatLifecycleConfiguration): LifecycleAuditResult;
export declare function assertCompanionChatLifecycleConfiguration(configuration: CompanionChatLifecycleConfiguration): void;
/** Adapter must inspect synthesized/deployed controls rather than return desired values. */
export interface CompanionChatLifecycleDeploymentInspector {
    inspectDeployedControls(): Promise<CompanionChatLifecycleConfiguration>;
}
export declare function verifyCompanionChatLifecycleDeployment(inspector: CompanionChatLifecycleDeploymentInspector): Promise<CompanionChatLifecycleConfiguration>;
export interface CompanionSessionCacheStorage {
    clearSession(sessionId: string): Promise<void>;
}
export interface CompanionSessionMetadataStorage {
    /** Clears signed locator and any other session-owned browser metadata. */
    clearSession(sessionId: string): Promise<void>;
}
export interface ClearExpiredCompanionChatClientStateInput {
    readonly sessionId: string;
    readonly expiresAt: string;
    readonly now: Date;
    readonly offlineStorage: Pick<CompanionChatOfflineStorage, 'clearSession'>;
    readonly sessionCacheStorage: CompanionSessionCacheStorage;
    readonly sessionMetadataStorage: CompanionSessionMetadataStorage;
}
/** Clears all session-owned state; generic approved content caches remain reusable. */
export declare function clearExpiredCompanionChatClientState(input: ClearExpiredCompanionChatClientStateInput): Promise<boolean>;
export interface DeadlineScheduler {
    schedule(callback: () => void, delayMilliseconds: number): unknown;
    cancel(handle: unknown): void;
}
export type CompanionChatExpirySnapshot = 'ACTIVE' | 'EXPIRED';
export interface CompanionChatExpiryControllerOptions extends Omit<ClearExpiredCompanionChatClientStateInput, 'now'> {
    readonly now?: () => Date;
    readonly scheduler?: DeadlineScheduler;
}
/**
 * Observable exact-cutoff controller for a mounted route. It publishes EXPIRED
 * before asynchronous cleanup so stale UI and handlers are removed immediately.
 */
export declare class CompanionChatExpiryController {
    #private;
    private readonly options;
    constructor(options: CompanionChatExpiryControllerOptions);
    readonly getSnapshot: () => CompanionChatExpirySnapshot;
    readonly subscribe: (listener: () => void) => (() => void);
    start(): () => void;
    stop(): void;
    /** Allows connectivity/session responses to force an immediate authoritative check. */
    observeNow(): CompanionChatExpirySnapshot;
    waitForCleanup(): Promise<void>;
}
//# sourceMappingURL=companion-chat-lifecycle.d.ts.map