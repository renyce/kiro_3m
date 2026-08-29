import { z } from 'zod';
import { SessionExpiredError, SessionIdSchema, } from './session.js';
export const ProfileConsentStateSchema = z.enum(['UNDECIDED', 'GRANTED', 'DECLINED']);
export const PROFILE_DISCLOSURE_SIGNALS = Object.freeze([
    'BEHAVIORAL_ANSWERS',
    'EXHIBITS_VISITED',
    'APP_ACTIVE_EXHIBIT_TIME',
    'FOLLOW_UP_COUNTS',
]);
export const PROFILE_DISCLOSURE_LOCALE_KEY = 'consent.profile.signalDisclosure';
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
/** Consent reads and writes are reachable only through an active signed locator. */
export class ProfileConsentService {
    repository;
    disclosureVersion;
    expiry;
    clock;
    constructor(repository, disclosureVersion, expiry, clock = { now: () => new Date() }) {
        this.repository = repository;
        this.disclosureVersion = disclosureVersion;
        this.expiry = expiry;
        this.clock = clock;
        if (disclosureVersion.trim().length === 0) {
            throw new RangeError('Disclosure version must not be empty');
        }
    }
    async disclose(locator) {
        return this.expiry.withAuthorizedMutation(locator, async (session) => {
            const existing = await this.repository.get(session.sessionId);
            if (existing !== undefined)
                return existing;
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
    async decide(locator, decision) {
        return this.expiry.withAuthorizedMutation(locator, async (session) => {
            const existing = await this.repository.get(session.sessionId);
            const current = existing ?? ProfileConsentRecordSchema.parse({
                sessionId: session.sessionId,
                state: 'UNDECIDED',
                disclosureLocaleKey: PROFILE_DISCLOSURE_LOCALE_KEY,
                disclosureVersion: this.disclosureVersion,
                disclosedAt: this.clock.now().toISOString(),
            });
            if (current.state === decision)
                return current;
            const record = ProfileConsentRecordSchema.parse({
                ...current,
                state: decision,
                decidedAt: this.clock.now().toISOString(),
            });
            await this.#put(locator, session, record);
            return record;
        });
    }
    async accessFor(locator) {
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
    async #put(locator, session, record) {
        const completionSession = await this.expiry.authorize(locator);
        if (completionSession.sessionId !== session.sessionId ||
            completionSession.expiresAt !== session.expiresAt) {
            throw new SessionExpiredError();
        }
        const written = await this.repository.putIfSessionActive({
            record,
            expiresAt: session.expiresAt,
        });
        if (!written)
            throw new SessionExpiredError();
    }
}
//# sourceMappingURL=consent.js.map