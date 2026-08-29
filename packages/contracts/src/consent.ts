import { z } from 'zod';

import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import {
  SessionExpiredError,
  SessionIdSchema,
  type AnonymousSession,
  type SessionId,
} from './session.js';

export const ProfileConsentStateSchema = z.enum(['UNDECIDED', 'GRANTED', 'DECLINED']);
export type ProfileConsentState = z.infer<typeof ProfileConsentStateSchema>;

export const PROFILE_DISCLOSURE_SIGNALS = Object.freeze([
  'BEHAVIORAL_ANSWERS',
  'EXHIBITS_VISITED',
  'APP_ACTIVE_EXHIBIT_TIME',
  'FOLLOW_UP_COUNTS',
] as const);

export const PROFILE_DISCLOSURE_LOCALE_KEY =
  'consent.profile.signalDisclosure' as const;

export const ProfileConsentRecordSchema = z
  .object({
    sessionId: SessionIdSchema,
    state: ProfileConsentStateSchema,
    disclosureLocaleKey: z.literal(PROFILE_DISCLOSURE_LOCALE_KEY),
    disclosureVersion: z.string().trim().min(1).max(128),
    disclosedAt: z.iso.datetime({ offset: true }),
    decidedAt: z.iso.datetime({ offset: true }).optional(),
  })
  .strict()
  .superRefine((record, context) => {
    if ((record.state === 'UNDECIDED') !== (record.decidedAt === undefined)) {
      context.addIssue({
        code: 'custom',
        path: ['decidedAt'],
        message: 'Only decided consent records include decidedAt',
      });
    }
  })
  .readonly();
export type ProfileConsentRecord = z.infer<typeof ProfileConsentRecordSchema>;

export interface ProfileConsentRepository {
  get(sessionId: SessionId): Promise<ProfileConsentRecord | undefined>;
  /** Must atomically reject when repository server time is at or after expiresAt. */
  putIfSessionActive(input: {
    readonly record: ProfileConsentRecord;
    readonly expiresAt: string;
  }): Promise<boolean>;
}

export interface ConsentClock {
  now(): Date;
}

export interface ProfileAccessDecision {
  readonly canBrowseApprovedFacts: true;
  readonly canCollectProfileSignals: boolean;
  readonly canProduceSpiritAnimal: boolean;
  readonly requiresDisclosure: boolean;
  readonly state: ProfileConsentState;
}

/** Consent reads and writes are reachable only through an active signed locator. */
export class ProfileConsentService {
  constructor(
    private readonly repository: ProfileConsentRepository,
    private readonly disclosureVersion: string,
    private readonly expiry: SessionExpiryMiddleware,
    private readonly clock: ConsentClock = { now: () => new Date() },
  ) {
    if (disclosureVersion.trim().length === 0) {
      throw new RangeError('Disclosure version must not be empty');
    }
  }

  async disclose(locator: string): Promise<ProfileConsentRecord> {
    return this.expiry.withAuthorizedMutation(locator, async (session) => {
      const existing = await this.repository.get(session.sessionId);
      if (existing !== undefined) return existing;
      const record = ProfileConsentRecordSchema.parse({
        sessionId: session.sessionId,
        state: 'UNDECIDED',
        disclosureLocaleKey: PROFILE_DISCLOSURE_LOCALE_KEY,
        disclosureVersion: this.disclosureVersion,
        disclosedAt: this.clock.now().toISOString(),
      });
      await this.#put(locator, session, record);
      return record;
    });
  }

  async decide(
    locator: string,
    decision: 'GRANTED' | 'DECLINED',
  ): Promise<ProfileConsentRecord> {
    return this.expiry.withAuthorizedMutation(locator, async (session) => {
      const existing = await this.repository.get(session.sessionId);
      const current = existing ?? ProfileConsentRecordSchema.parse({
        sessionId: session.sessionId,
        state: 'UNDECIDED',
        disclosureLocaleKey: PROFILE_DISCLOSURE_LOCALE_KEY,
        disclosureVersion: this.disclosureVersion,
        disclosedAt: this.clock.now().toISOString(),
      });
      if (current.state === decision) return current;
      const record = ProfileConsentRecordSchema.parse({
        ...current,
        state: decision,
        decidedAt: this.clock.now().toISOString(),
      });
      await this.#put(locator, session, record);
      return record;
    });
  }

  async accessFor(locator: string): Promise<ProfileAccessDecision> {
    return this.expiry.withAuthorizedRead(locator, async (session) => {
      const record = await this.repository.get(session.sessionId);
      const state = record?.state ?? 'UNDECIDED';
      const granted = state === 'GRANTED';
      return Object.freeze({
        canBrowseApprovedFacts: true,
        canCollectProfileSignals: granted,
        canProduceSpiritAnimal: granted,
        requiresDisclosure: record === undefined || state === 'UNDECIDED',
        state,
      });
    });
  }

  async #put(
    locator: string,
    session: AnonymousSession,
    record: ProfileConsentRecord,
  ): Promise<void> {
    const completionSession = await this.expiry.authorize(locator);
    if (
      completionSession.sessionId !== session.sessionId ||
      completionSession.expiresAt !== session.expiresAt
    ) {
      throw new SessionExpiredError();
    }
    const written = await this.repository.putIfSessionActive({
      record,
      expiresAt: session.expiresAt,
    });
    if (!written) throw new SessionExpiredError();
  }
}
