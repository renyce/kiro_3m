import { assertSessionActive, SessionExpiredError, } from './session.js';
/** Reuses the signed locator in one browser storage context. */
export class ActiveBrowserSessionService {
    sessions;
    locators;
    #pendingAccess;
    constructor(sessions, locators) {
        this.sessions = sessions;
        this.locators = locators;
    }
    async resolve() {
        const storedLocator = await this.locators.read();
        const access = storedLocator === undefined && this.#pendingAccess !== undefined
            ? this.#pendingAccess
            : await this.sessions.resumeOrCreate(storedLocator);
        if (storedLocator !== access.locator) {
            try {
                await this.locators.write(access.locator);
                this.#pendingAccess = undefined;
            }
            catch (error) {
                this.#pendingAccess = access;
                throw error;
            }
        }
        else {
            this.#pendingAccess = undefined;
        }
        return access;
    }
}
export class SessionLinkRecoveryError extends Error {
    constructor(message) {
        super(message);
        this.name = 'SessionLinkRecoveryError';
    }
}
function sameValue(left, right) {
    if (Object.is(left, right))
        return true;
    if (Array.isArray(left) && Array.isArray(right)) {
        return left.length === right.length && left.every((value, index) => sameValue(value, right[index]));
    }
    if (left !== null && right !== null && typeof left === 'object' && typeof right === 'object') {
        const leftRecord = left;
        const rightRecord = right;
        const leftKeys = Object.keys(leftRecord).sort();
        const rightKeys = Object.keys(rightRecord).sort();
        return sameValue(leftKeys, rightKeys) &&
            leftKeys.every((key) => sameValue(leftRecord[key], rightRecord[key]));
    }
    return false;
}
function preservesSessionState(authorized, transaction, oauth) {
    const { before, after } = transaction;
    return (sameValue(before.session, authorized) &&
        sameValue(after.session, before.session) &&
        sameValue(after.consent, before.consent) &&
        sameValue(after.visits, before.visits) &&
        sameValue(after.answers, before.answers) &&
        sameValue(after.trail, before.trail) &&
        after.instagram?.provider === 'INSTAGRAM' &&
        after.instagram.providerSubjectSurrogate === oauth.providerSubjectSurrogate &&
        sameValue(after.instagram.scopes, oauth.grantedScopes));
}
/** Atomically upgrades the existing guest state and fails closed on uncertain recovery. */
export class InstagramSessionLinkService {
    expiry;
    oauth;
    transactions;
    tokenRollback;
    now;
    constructor(expiry, oauth, transactions, tokenRollback, now = () => new Date()) {
        this.expiry = expiry;
        this.oauth = oauth;
        this.transactions = transactions;
        this.tokenRollback = tokenRollback;
        this.now = now;
    }
    async link(locator, callback) {
        const session = await this.expiry.authorize(locator);
        const oauth = await this.oauth.complete({ ...callback, session });
        if (!oauth.linked)
            return oauth;
        const transactionNow = this.now();
        try {
            assertSessionActive(session, transactionNow);
        }
        catch {
            await this.compensate(session, oauth);
            return this.expired(session.sessionId);
        }
        let result;
        try {
            result = await this.transactions.linkInstagramAtomically({
                session,
                expectedCreatedAt: session.createdAt,
                expectedExpiresAt: session.expiresAt,
                providerSubjectSurrogate: oauth.providerSubjectSurrogate,
                scopes: oauth.grantedScopes,
                linkedAt: transactionNow.toISOString(),
                serverNow: transactionNow.toISOString(),
            });
        }
        catch {
            await this.compensate(session, oauth);
            return Object.freeze({
                linked: false,
                sessionId: session.sessionId,
                continueAsGuest: true,
                reason: 'LINK_TRANSACTION_FAILED',
            });
        }
        if (!result.committed) {
            await this.compensate(session, oauth);
            return result.reason === 'SESSION_EXPIRED'
                ? this.expired(session.sessionId)
                : Object.freeze({
                    linked: false,
                    sessionId: session.sessionId,
                    continueAsGuest: true,
                    reason: 'LINK_TRANSACTION_FAILED',
                });
        }
        if (!preservesSessionState(session, result.transaction, oauth)) {
            await this.rollbackAndCompensate(result.transaction.transactionId, session, oauth);
            return Object.freeze({
                linked: false,
                sessionId: session.sessionId,
                continueAsGuest: true,
                reason: 'PRESERVATION_VIOLATION',
            });
        }
        try {
            assertSessionActive(session, this.now());
            const completion = await this.expiry.authorize(locator);
            if (completion.sessionId !== session.sessionId || completion.expiresAt !== session.expiresAt) {
                throw new SessionExpiredError();
            }
        }
        catch {
            await this.rollbackAndCompensate(result.transaction.transactionId, session, oauth);
            return this.expired(session.sessionId);
        }
        return Object.freeze({
            linked: true,
            sessionId: session.sessionId,
            providerSubjectSurrogate: oauth.providerSubjectSurrogate,
            grantedScopes: Object.freeze([...oauth.grantedScopes]),
        });
    }
    expired(sessionId) {
        return Object.freeze({
            linked: false,
            sessionId,
            continueAsGuest: true,
            reason: 'SESSION_EXPIRED',
        });
    }
    async rollbackAndCompensate(transactionId, session, oauth) {
        const [rollback, cleanup] = await Promise.allSettled([
            this.transactions.rollback(transactionId),
            this.compensate(session, oauth),
        ]);
        if (rollback.status !== 'fulfilled' ||
            rollback.value !== true ||
            cleanup.status !== 'fulfilled') {
            throw new SessionLinkRecoveryError('Session link recovery was not confirmed; guest state cannot be reported as unchanged');
        }
    }
    async compensate(session, oauth) {
        try {
            await this.tokenRollback.removeOrQueueInstagramToken({
                sessionId: session.sessionId,
                providerSubjectSurrogate: oauth.providerSubjectSurrogate,
            });
        }
        catch {
            throw new SessionLinkRecoveryError('Provider token cleanup was neither completed nor durably queued');
        }
    }
}
//# sourceMappingURL=session-linking.js.map