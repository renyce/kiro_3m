import type { AnonymousSession, ServerClock } from './session.js';
export interface InstagramCapabilityConfig {
    readonly enabled: boolean;
    readonly approvedScopes: readonly string[];
}
export type InstagramEligibility = {
    readonly eligible: true;
} | {
    readonly eligible: false;
    readonly reason: 'ACCOUNT_INELIGIBLE' | 'PROVIDER_UNAVAILABLE';
};
export interface InstagramOAuthProvider {
    checkEligibility(): Promise<InstagramEligibility>;
    exchange(input: {
        readonly authorizationCode: string;
        readonly redirectUri: string;
        readonly scopes: readonly string[];
        readonly pkceVerifier: string;
    }): Promise<{
        readonly accessToken: string;
        readonly providerSubject: string;
        readonly grantedScopes: readonly string[];
        readonly providerExpiresAt: string;
    }>;
}
/** Consumes a one-time state bound to the same guest session and redirect URI. */
export interface OAuthCallbackProofVerifier {
    consume(input: {
        readonly sessionId: string;
        readonly state: string;
        readonly redirectUri: string;
    }): Promise<{
        readonly valid: true;
        readonly pkceVerifier: string;
    } | {
        readonly valid: false;
    }>;
}
/** Provider credentials cross this server-only conditional boundary and are never returned. */
export interface ServerTokenVault {
    storeIfActive(input: {
        readonly sessionId: string;
        readonly provider: 'INSTAGRAM';
        readonly providerSubjectSurrogate: string;
        readonly accessToken: string;
        readonly scopes: readonly string[];
        readonly serverNow: string;
        readonly sessionExpiresAt: string;
        readonly deleteAt: string;
    }): Promise<boolean>;
}
export type InstagramCapability = {
    readonly available: true;
    readonly approvedScopes: readonly string[];
} | {
    readonly available: false;
    readonly reason: 'DISABLED' | 'ACCOUNT_INELIGIBLE' | 'PROVIDER_UNAVAILABLE';
};
export type InstagramOAuthOutcome = {
    readonly linked: true;
    readonly sessionId: string;
    readonly providerSubjectSurrogate: string;
    readonly grantedScopes: readonly string[];
} | {
    readonly linked: false;
    readonly sessionId: string;
    readonly continueAsGuest: true;
    readonly reason: 'DISABLED' | 'ACCOUNT_INELIGIBLE' | 'PROVIDER_UNAVAILABLE' | 'DENIED' | 'CALLBACK_INVALID' | 'PROVIDER_FAILURE' | 'SCOPE_MISMATCH' | 'SESSION_EXPIRED';
};
export interface CompleteInstagramOAuthInput {
    readonly session: AnonymousSession;
    readonly authorizationCode?: string;
    readonly state?: string;
    readonly redirectUri: string;
    readonly denied?: boolean;
}
/** Capability and exchange adapter; atomic session linking remains a Wave 3 concern. */
export declare class InstagramOAuthAdapter {
    #private;
    private readonly config;
    private readonly provider;
    private readonly callbackProofs;
    private readonly tokenVault;
    private readonly subjectHmacKey;
    private readonly clock;
    constructor(config: InstagramCapabilityConfig, provider: InstagramOAuthProvider, callbackProofs: OAuthCallbackProofVerifier, tokenVault: ServerTokenVault, subjectHmacKey: string | Uint8Array, clock?: ServerClock);
    capability(session: AnonymousSession): Promise<InstagramCapability>;
    complete(input: CompleteInstagramOAuthInput): Promise<InstagramOAuthOutcome>;
}
//# sourceMappingURL=oauth.d.ts.map