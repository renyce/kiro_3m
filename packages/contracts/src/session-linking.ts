import type { ProfileConsentRecord } from './consent.js';
import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import type {
  CompleteInstagramOAuthInput,
  InstagramOAuthAdapter,
  InstagramOAuthOutcome,
} from './oauth.js';
import {
  assertSessionActive,
  SessionExpiredError,
  type AnonymousSession,
  type AnonymousSessionAccess,
  type AnonymousSessionService,
} from './session.js';

export interface BrowserSessionLocatorStore {
  read(): Promise<string | undefined>;
  write(locator: string): Promise<void>;
}

/** Reuses the signed locator in one browser storage context. */
export class ActiveBrowserSessionService {
  #pendingAccess: AnonymousSessionAccess | undefined;

  constructor(
    private readonly sessions: AnonymousSessionService,
    private readonly locators: BrowserSessionLocatorStore,
  ) {}

  async resolve(): Promise<AnonymousSessionAccess> {
    const storedLocator = await this.locators.read();
    const access = storedLocator === undefined && this.#pendingAccess !== undefined
      ? this.#pendingAccess
      : await this.sessions.resumeOrCreate(storedLocator);
    if (storedLocator !== access.locator) {
      try {
        await this.locators.write(access.locator);
        this.#pendingAccess = undefined;
      } catch (error) {
        this.#pendingAccess = access;
        throw error;
      }
    } else {
      this.#pendingAccess = undefined;
    }
    return access;
  }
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

export type SessionLinkTransactionResult =
  | { readonly committed: true; readonly transaction: SessionLinkTransaction }
  | { readonly committed: false; readonly reason: 'CONDITION_FAILED' | 'SESSION_EXPIRED' };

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

export class SessionLinkRecoveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SessionLinkRecoveryError';
  }
}

export type InstagramSessionLinkOutcome =
  | {
      readonly linked: true;
      readonly sessionId: string;
      readonly providerSubjectSurrogate: string;
      readonly grantedScopes: readonly string[];
    }
  | Extract<InstagramOAuthOutcome, { readonly linked: false }>
  | {
      readonly linked: false;
      readonly sessionId: string;
      readonly continueAsGuest: true;
      readonly reason: 'LINK_TRANSACTION_FAILED' | 'PRESERVATION_VIOLATION';
    };

function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, index) => sameValue(value, right[index]));
  }
  if (left !== null && right !== null && typeof left === 'object' && typeof right === 'object') {
    const leftRecord = left as Record<string, unknown>;
    const rightRecord = right as Record<string, unknown>;
    const leftKeys = Object.keys(leftRecord).sort();
    const rightKeys = Object.keys(rightRecord).sort();
    return sameValue(leftKeys, rightKeys) &&
      leftKeys.every((key) => sameValue(leftRecord[key], rightRecord[key]));
  }
  return false;
}

function preservesSessionState(
  authorized: AnonymousSession,
  transaction: SessionLinkTransaction,
  oauth: Extract<InstagramOAuthOutcome, { readonly linked: true }>,
): boolean {
  const { before, after } = transaction;
  return (
    sameValue(before.session, authorized) &&
    sameValue(after.session, before.session) &&
    sameValue(after.consent, before.consent) &&
    sameValue(after.visits, before.visits) &&
    sameValue(after.answers, before.answers) &&
    sameValue(after.trail, before.trail) &&
    after.instagram?.provider === 'INSTAGRAM' &&
    after.instagram.providerSubjectSurrogate === oauth.providerSubjectSurrogate &&
    sameValue(after.instagram.scopes, oauth.grantedScopes)
  );
}

/** Atomically upgrades the existing guest state and fails closed on uncertain recovery. */
export class InstagramSessionLinkService {
  constructor(
    private readonly expiry: SessionExpiryMiddleware,
    private readonly oauth: InstagramOAuthAdapter,
    private readonly transactions: SessionLinkTransactionRepository,
    private readonly tokenRollback: ProviderTokenRollback,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async link(
    locator: string,
    callback: Omit<CompleteInstagramOAuthInput, 'session'>,
  ): Promise<InstagramSessionLinkOutcome> {
    const session = await this.expiry.authorize(locator);
    const oauth = await this.oauth.complete({ ...callback, session });
    if (!oauth.linked) return oauth;

    const transactionNow = this.now();
    try {
      assertSessionActive(session, transactionNow);
    } catch {
      await this.compensate(session, oauth);
      return this.expired(session.sessionId);
    }

    let result: SessionLinkTransactionResult;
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
    } catch {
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
            reason: 'LINK_TRANSACTION_FAILED' as const,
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
    } catch {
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

  private expired(sessionId: string): InstagramSessionLinkOutcome {
    return Object.freeze({
      linked: false,
      sessionId,
      continueAsGuest: true,
      reason: 'SESSION_EXPIRED',
    });
  }

  private async rollbackAndCompensate(
    transactionId: string,
    session: AnonymousSession,
    oauth: Extract<InstagramOAuthOutcome, { readonly linked: true }>,
  ): Promise<void> {
    const [rollback, cleanup] = await Promise.allSettled([
      this.transactions.rollback(transactionId),
      this.compensate(session, oauth),
    ]);
    if (
      rollback.status !== 'fulfilled' ||
      rollback.value !== true ||
      cleanup.status !== 'fulfilled'
    ) {
      throw new SessionLinkRecoveryError(
        'Session link recovery was not confirmed; guest state cannot be reported as unchanged',
      );
    }
  }

  private async compensate(
    session: AnonymousSession,
    oauth: Extract<InstagramOAuthOutcome, { readonly linked: true }>,
  ): Promise<void> {
    try {
      await this.tokenRollback.removeOrQueueInstagramToken({
        sessionId: session.sessionId,
        providerSubjectSurrogate: oauth.providerSubjectSurrogate,
      });
    } catch {
      throw new SessionLinkRecoveryError(
        'Provider token cleanup was neither completed nor durably queued',
      );
    }
  }
}
