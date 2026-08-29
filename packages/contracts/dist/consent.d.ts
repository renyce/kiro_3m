import { z } from 'zod';
import type { SessionExpiryMiddleware } from './expiry-middleware.js';
import { type SessionId } from './session.js';
export declare const ProfileConsentStateSchema: z.ZodEnum<{
    DECLINED: "DECLINED";
    GRANTED: "GRANTED";
    UNDECIDED: "UNDECIDED";
}>;
export type ProfileConsentState = z.infer<typeof ProfileConsentStateSchema>;
export declare const PROFILE_DISCLOSURE_SIGNALS: readonly ["BEHAVIORAL_ANSWERS", "EXHIBITS_VISITED", "APP_ACTIVE_EXHIBIT_TIME", "FOLLOW_UP_COUNTS"];
export declare const PROFILE_DISCLOSURE_LOCALE_KEY: 'consent.profile.signalDisclosure';
export declare const ProfileConsentRecordSchema: z.ZodReadonly<z.ZodObject<{
    sessionId: z.ZodString;
    state: z.ZodEnum<{
        DECLINED: "DECLINED";
        GRANTED: "GRANTED";
        UNDECIDED: "UNDECIDED";
    }>;
    disclosureLocaleKey: z.ZodLiteral<"consent.profile.signalDisclosure">;
    disclosureVersion: z.ZodString;
    disclosedAt: z.ZodISODateTime;
    decidedAt: z.ZodOptional<z.ZodISODateTime>;
}, z.core.$strict>>;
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
export declare class ProfileConsentService {
    #private;
    private readonly repository;
    private readonly disclosureVersion;
    private readonly expiry;
    private readonly clock;
    constructor(repository: ProfileConsentRepository, disclosureVersion: string, expiry: SessionExpiryMiddleware, clock?: ConsentClock);
    disclose(locator: string): Promise<ProfileConsentRecord>;
    decide(locator: string, decision: 'GRANTED' | 'DECLINED'): Promise<ProfileConsentRecord>;
    accessFor(locator: string): Promise<ProfileAccessDecision>;
}
//# sourceMappingURL=consent.d.ts.map