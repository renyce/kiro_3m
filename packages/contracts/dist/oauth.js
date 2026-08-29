import { createHmac } from 'node:crypto';
import { assertSessionActive, systemClock } from './session.js';
function normalizeScopes(scopes) {
    const normalized = [...new Set(scopes.map((scope) => scope.trim()).filter(Boolean))].sort();
    if (normalized.length === 0) {
        throw new RangeError('At least one minimum approved OAuth scope is required');
    }
    return Object.freeze(normalized);
}
function sameScopes(left, right) {
    return left.length === right.length && left.every((scope, index) => scope === right[index]);
}
function guestFallback(sessionId, reason) {
    return Object.freeze({ linked: false, sessionId, continueAsGuest: true, reason });
}
/** Capability and exchange adapter; atomic session linking remains a Wave 3 concern. */
export class InstagramOAuthAdapter {
    config;
    provider;
    callbackProofs;
    tokenVault;
    subjectHmacKey;
    clock;
    #approvedScopes;
    constructor(config, provider, callbackProofs, tokenVault, subjectHmacKey, clock = systemClock) {
        this.config = config;
        this.provider = provider;
        this.callbackProofs = callbackProofs;
        this.tokenVault = tokenVault;
        this.subjectHmacKey = subjectHmacKey;
        this.clock = clock;
        this.#approvedScopes = normalizeScopes(config.approvedScopes);
        if (Buffer.byteLength(subjectHmacKey) < 32) {
            throw new RangeError('Provider subject surrogate key must be at least 32 bytes');
        }
    }
    async capability(session) {
        try {
            assertSessionActive(session, this.clock.now());
        }
        catch {
            return Object.freeze({ available: false, reason: 'PROVIDER_UNAVAILABLE' });
        }
        if (!this.config.enabled) {
            return Object.freeze({ available: false, reason: 'DISABLED' });
        }
        try {
            const eligibility = await this.provider.checkEligibility();
            return eligibility.eligible
                ? Object.freeze({ available: true, approvedScopes: this.#approvedScopes })
                : Object.freeze({ available: false, reason: eligibility.reason });
        }
        catch {
            return Object.freeze({ available: false, reason: 'PROVIDER_UNAVAILABLE' });
        }
    }
    async complete(input) {
        const sessionId = input.session.sessionId;
        try {
            assertSessionActive(input.session, this.clock.now());
        }
        catch {
            return guestFallback(sessionId, 'SESSION_EXPIRED');
        }
        if (!this.config.enabled)
            return guestFallback(sessionId, 'DISABLED');
        if (input.denied === true)
            return guestFallback(sessionId, 'DENIED');
        if (input.authorizationCode === undefined || input.state === undefined) {
            return guestFallback(sessionId, 'CALLBACK_INVALID');
        }
        let eligibility;
        try {
            eligibility = await this.provider.checkEligibility();
        }
        catch {
            return guestFallback(sessionId, 'PROVIDER_UNAVAILABLE');
        }
        if (!eligibility.eligible)
            return guestFallback(sessionId, eligibility.reason);
        let proof;
        try {
            proof = await this.callbackProofs.consume({
                sessionId,
                state: input.state,
                redirectUri: input.redirectUri,
            });
        }
        catch {
            return guestFallback(sessionId, 'CALLBACK_INVALID');
        }
        if (!proof.valid || proof.pkceVerifier.trim().length < 43) {
            return guestFallback(sessionId, 'CALLBACK_INVALID');
        }
        try {
            const exchanged = await this.provider.exchange({
                authorizationCode: input.authorizationCode,
                redirectUri: input.redirectUri,
                scopes: this.#approvedScopes,
                pkceVerifier: proof.pkceVerifier,
            });
            const grantedScopes = normalizeScopes(exchanged.grantedScopes);
            if (!sameScopes(grantedScopes, this.#approvedScopes)) {
                return guestFallback(sessionId, 'SCOPE_MISMATCH');
            }
            if (exchanged.accessToken.trim().length === 0 ||
                exchanged.providerSubject.trim().length === 0) {
                return guestFallback(sessionId, 'PROVIDER_FAILURE');
            }
            const serverNow = this.clock.now();
            try {
                assertSessionActive(input.session, serverNow);
            }
            catch {
                return guestFallback(sessionId, 'SESSION_EXPIRED');
            }
            const sessionExpiry = Date.parse(input.session.expiresAt);
            const providerExpiry = Date.parse(exchanged.providerExpiresAt);
            if (!Number.isFinite(providerExpiry) || providerExpiry <= serverNow.getTime()) {
                return guestFallback(sessionId, 'PROVIDER_FAILURE');
            }
            const deleteAt = new Date(Math.min(sessionExpiry, providerExpiry)).toISOString();
            const providerSubjectSurrogate = `instagram:${createHmac('sha256', this.subjectHmacKey)
                .update(exchanged.providerSubject, 'utf8')
                .digest('hex')}`;
            const stored = await this.tokenVault.storeIfActive({
                sessionId,
                provider: 'INSTAGRAM',
                providerSubjectSurrogate,
                accessToken: exchanged.accessToken,
                scopes: grantedScopes,
                serverNow: serverNow.toISOString(),
                sessionExpiresAt: input.session.expiresAt,
                deleteAt,
            });
            if (!stored)
                return guestFallback(sessionId, 'SESSION_EXPIRED');
            return Object.freeze({
                linked: true,
                sessionId,
                providerSubjectSurrogate,
                grantedScopes,
            });
        }
        catch {
            return guestFallback(sessionId, 'PROVIDER_FAILURE');
        }
    }
}
//# sourceMappingURL=oauth.js.map