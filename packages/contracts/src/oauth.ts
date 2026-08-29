import { createHmac } from 'node:crypto';

import type { AnonymousSession, ServerClock } from './session.js';
import { assertSessionActive, systemClock } from './session.js';

export interface InstagramCapabilityConfig {
  readonly enabled: boolean;
  readonly approvedScopes: readonly string[];
}

export type InstagramEligibility =
  | { readonly eligible: true }
  | { readonly eligible: false; readonly reason: 'ACCOUNT_INELIGIBLE' | 'PROVIDER_UNAVAILABLE' };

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
  }): Promise<
    | { readonly valid: true; readonly pkceVerifier: string }
    | { readonly valid: false }
  >;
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

export type InstagramCapability =
  | { readonly available: true; readonly approvedScopes: readonly string[] }
  | {
      readonly available: false;
      readonly reason: 'DISABLED' | 'ACCOUNT_INELIGIBLE' | 'PROVIDER_UNAVAILABLE';
    };

export type InstagramOAuthOutcome =
  | {
      readonly linked: true;
      readonly sessionId: string;
      readonly providerSubjectSurrogate: string;
      readonly grantedScopes: readonly string[];
    }
  | {
      readonly linked: false;
      readonly sessionId: string;
      readonly continueAsGuest: true;
      readonly reason:
        | 'DISABLED'
        | 'ACCOUNT_INELIGIBLE'
        | 'PROVIDER_UNAVAILABLE'
        | 'DENIED'
        | 'CALLBACK_INVALID'
        | 'PROVIDER_FAILURE'
        | 'SCOPE_MISMATCH'
        | 'SESSION_EXPIRED';
    };

export interface CompleteInstagramOAuthInput {
  readonly session: AnonymousSession;
  readonly authorizationCode?: string;
  readonly state?: string;
  readonly redirectUri: string;
  readonly denied?: boolean;
}

function normalizeScopes(scopes: readonly string[]): readonly string[] {
  const normalized = [...new Set(scopes.map((scope) => scope.trim()).filter(Boolean))].sort();
  if (normalized.length === 0) {
    throw new RangeError('At least one minimum approved OAuth scope is required');
  }
  return Object.freeze(normalized);
}

function sameScopes(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((scope, index) => scope === right[index]);
}

function guestFallback(
  sessionId: string,
  reason: Extract<InstagramOAuthOutcome, { linked: false }>['reason'],
): InstagramOAuthOutcome {
  return Object.freeze({ linked: false, sessionId, continueAsGuest: true, reason });
}

/** Capability and exchange adapter; atomic session linking remains a Wave 3 concern. */
export class InstagramOAuthAdapter {
  readonly #approvedScopes: readonly string[];

  constructor(
    private readonly config: InstagramCapabilityConfig,
    private readonly provider: InstagramOAuthProvider,
    private readonly callbackProofs: OAuthCallbackProofVerifier,
    private readonly tokenVault: ServerTokenVault,
    private readonly subjectHmacKey: string | Uint8Array,
    private readonly clock: ServerClock = systemClock,
  ) {
    this.#approvedScopes = normalizeScopes(config.approvedScopes);
    if (Buffer.byteLength(subjectHmacKey) < 32) {
      throw new RangeError('Provider subject surrogate key must be at least 32 bytes');
    }
  }

  async capability(session: AnonymousSession): Promise<InstagramCapability> {
    try {
      assertSessionActive(session, this.clock.now());
    } catch {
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
    } catch {
      return Object.freeze({ available: false, reason: 'PROVIDER_UNAVAILABLE' });
    }
  }

  async complete(input: CompleteInstagramOAuthInput): Promise<InstagramOAuthOutcome> {
    const sessionId = input.session.sessionId;
    try {
      assertSessionActive(input.session, this.clock.now());
    } catch {
      return guestFallback(sessionId, 'SESSION_EXPIRED');
    }
    if (!this.config.enabled) return guestFallback(sessionId, 'DISABLED');
    if (input.denied === true) return guestFallback(sessionId, 'DENIED');
    if (input.authorizationCode === undefined || input.state === undefined) {
      return guestFallback(sessionId, 'CALLBACK_INVALID');
    }

    let eligibility: InstagramEligibility;
    try {
      eligibility = await this.provider.checkEligibility();
    } catch {
      return guestFallback(sessionId, 'PROVIDER_UNAVAILABLE');
    }
    if (!eligibility.eligible) return guestFallback(sessionId, eligibility.reason);

    let proof: Awaited<ReturnType<OAuthCallbackProofVerifier['consume']>>;
    try {
      proof = await this.callbackProofs.consume({
        sessionId,
        state: input.state,
        redirectUri: input.redirectUri,
      });
    } catch {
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
      if (
        exchanged.accessToken.trim().length === 0 ||
        exchanged.providerSubject.trim().length === 0
      ) {
        return guestFallback(sessionId, 'PROVIDER_FAILURE');
      }

      const serverNow = this.clock.now();
      try {
        assertSessionActive(input.session, serverNow);
      } catch {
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
      if (!stored) return guestFallback(sessionId, 'SESSION_EXPIRED');

      return Object.freeze({
        linked: true,
        sessionId,
        providerSubjectSurrogate,
        grantedScopes,
      });
    } catch {
      return guestFallback(sessionId, 'PROVIDER_FAILURE');
    }
  }
}
