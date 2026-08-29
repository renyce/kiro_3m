export const COMPANION_CHAT_SESSION_STATE_ENTITIES = Object.freeze([
    'SESSION',
    'CONSENT',
    'VISIT',
    'EVENT',
    'ANSWER_PROJECTION',
    'CHAT_HISTORY',
    'TRAIL',
    'OAUTH_TOKEN',
]);
const REQUIRED_CLIENT_STORES = Object.freeze([
    'currentAnswers',
    'eventOutbox',
    'sessionMetadata',
    'sessionCacheStorage',
]);
/** Required deployment values, not evidence that a deployment is compliant. */
export const COMPANION_CHAT_LIFECYCLE_CONFIGURATION = Object.freeze({
    dynamoDbTtlEnabled: true,
    dynamoDbTtlAttribute: 'ttlEpochSeconds',
    stateEntitiesUsingImmutableSessionExpiry: COMPANION_CHAT_SESSION_STATE_ENTITIES,
    providerTokensDeletedAtOrBeforeExpiry: true,
    physicalDeletionGrantsAccess: false,
    serverAuthorizationRule: 'NOW_STRICTLY_BEFORE_EXPIRES_AT',
    clientStoresClearedOnObservedExpiry: REQUIRED_CLIENT_STORES,
});
export function auditCompanionChatLifecycleConfiguration(configuration) {
    const violations = [];
    if (!configuration.dynamoDbTtlEnabled)
        violations.push('DYNAMODB_TTL_DISABLED');
    if (configuration.dynamoDbTtlAttribute !== 'ttlEpochSeconds') {
        violations.push('INVALID_DYNAMODB_TTL_ATTRIBUTE');
    }
    for (const entity of COMPANION_CHAT_SESSION_STATE_ENTITIES) {
        if (!configuration.stateEntitiesUsingImmutableSessionExpiry.includes(entity)) {
            violations.push(`MISSING_SESSION_EXPIRY_ENTITY:${entity}`);
        }
    }
    if (!configuration.providerTokensDeletedAtOrBeforeExpiry) {
        violations.push('PROVIDER_TOKEN_CLEANUP_AFTER_EXPIRY');
    }
    if (configuration.physicalDeletionGrantsAccess) {
        violations.push('PHYSICAL_DELETION_USED_FOR_AUTHORIZATION');
    }
    if (configuration.serverAuthorizationRule !== 'NOW_STRICTLY_BEFORE_EXPIRES_AT') {
        violations.push('INVALID_SERVER_AUTHORIZATION_RULE');
    }
    for (const store of REQUIRED_CLIENT_STORES) {
        if (!configuration.clientStoresClearedOnObservedExpiry.includes(store)) {
            violations.push(`MISSING_CLIENT_EXPIRY_CLEANUP:${store}`);
        }
    }
    return Object.freeze({
        compliant: violations.length === 0,
        violations: Object.freeze(violations),
    });
}
export function assertCompanionChatLifecycleConfiguration(configuration) {
    const audit = auditCompanionChatLifecycleConfiguration(configuration);
    if (!audit.compliant) {
        throw new Error(`Companion Chat lifecycle configuration failed: ${audit.violations.join(', ')}`);
    }
}
export async function verifyCompanionChatLifecycleDeployment(inspector) {
    const deployed = await inspector.inspectDeployedControls();
    assertCompanionChatLifecycleConfiguration(deployed);
    return deployed;
}
/** Clears all session-owned state; generic approved content caches remain reusable. */
export async function clearExpiredCompanionChatClientState(input) {
    const expiresAt = Date.parse(input.expiresAt);
    const now = input.now.getTime();
    if (!Number.isFinite(now))
        throw new RangeError('Expiry cleanup requires a valid current time');
    if (Number.isFinite(expiresAt) && now < expiresAt)
        return false;
    await Promise.all([
        input.offlineStorage.clearSession(input.sessionId),
        input.sessionCacheStorage.clearSession(input.sessionId),
        input.sessionMetadataStorage.clearSession(input.sessionId),
    ]);
    return true;
}
const MAX_TIMER_DELAY = 2_147_483_647;
const defaultScheduler = {
    schedule: (callback, delayMilliseconds) => setTimeout(callback, delayMilliseconds),
    cancel: (handle) => clearTimeout(handle),
};
/**
 * Observable exact-cutoff controller for a mounted route. It publishes EXPIRED
 * before asynchronous cleanup so stale UI and handlers are removed immediately.
 */
export class CompanionChatExpiryController {
    options;
    #now;
    #scheduler;
    #listeners = new Set();
    #snapshot;
    #timer;
    #cleanupPromise;
    constructor(options) {
        this.options = options;
        this.#now = options.now ?? (() => new Date());
        this.#scheduler = options.scheduler ?? defaultScheduler;
        const expiresAt = Date.parse(options.expiresAt);
        this.#snapshot = !Number.isFinite(expiresAt) || this.#now().getTime() >= expiresAt
            ? 'EXPIRED'
            : 'ACTIVE';
    }
    getSnapshot = () => this.#snapshot;
    subscribe = (listener) => {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    };
    start() {
        if (this.#snapshot === 'EXPIRED') {
            this.#beginCleanup();
        }
        else {
            this.#scheduleNextCheck();
        }
        return () => this.stop();
    }
    stop() {
        if (this.#timer !== undefined) {
            this.#scheduler.cancel(this.#timer);
            this.#timer = undefined;
        }
    }
    /** Allows connectivity/session responses to force an immediate authoritative check. */
    observeNow() {
        const expiresAt = Date.parse(this.options.expiresAt);
        if (!Number.isFinite(expiresAt) || this.#now().getTime() >= expiresAt) {
            this.#expire();
        }
        return this.#snapshot;
    }
    async waitForCleanup() {
        await this.#cleanupPromise;
    }
    #scheduleNextCheck() {
        this.stop();
        const expiresAt = Date.parse(this.options.expiresAt);
        const delay = Number.isFinite(expiresAt)
            ? Math.max(0, Math.min(expiresAt - this.#now().getTime(), MAX_TIMER_DELAY))
            : 0;
        this.#timer = this.#scheduler.schedule(() => {
            this.#timer = undefined;
            if (this.observeNow() === 'ACTIVE')
                this.#scheduleNextCheck();
        }, delay);
    }
    #expire() {
        if (this.#snapshot !== 'EXPIRED') {
            this.#snapshot = 'EXPIRED';
            for (const listener of this.#listeners)
                listener();
        }
        this.stop();
        this.#beginCleanup();
    }
    #beginCleanup() {
        this.#cleanupPromise ??= clearExpiredCompanionChatClientState({
            sessionId: this.options.sessionId,
            expiresAt: this.options.expiresAt,
            now: this.#now(),
            offlineStorage: this.options.offlineStorage,
            sessionCacheStorage: this.options.sessionCacheStorage,
            sessionMetadataStorage: this.options.sessionMetadataStorage,
        });
    }
}
//# sourceMappingURL=companion-chat-lifecycle.js.map