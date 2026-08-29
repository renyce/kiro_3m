import { z } from 'zod';
export declare const PILOT_LOAD_ENVELOPE: Readonly<{
    activeSessions: 1000;
    sustainedRequestsPerSecond: 100;
    sustainedDurationSeconds: number;
    burstRequestsPerSecond: 300;
    burstDurationSeconds: 60;
    staticAndCachedP95Milliseconds: 2000;
    onlineChatP95Milliseconds: 5000;
    assumedChatTrafficShare: 0.35;
    concurrencyHeadroom: 1.25;
}>;
export declare const PILOT_CAPACITY_FLOORS: Readonly<{
    chatReservedConcurrency: number;
    eventReservedConcurrency: number;
    bedrockRequestsPerSecond: number;
}>;
export interface PilotCapacityConfiguration {
    readonly environment: 'STAGING';
    readonly dynamoDbBillingMode: 'PAY_PER_REQUEST';
    readonly apiGateway: {
        readonly sustainedRatePerSecond: number;
        readonly burstCapacity: number;
    };
    readonly chatLambda: {
        readonly reservedConcurrency: number;
        readonly bundleCacheEnabled: true;
    };
    readonly eventLambda: {
        readonly reservedConcurrency: number;
    };
    readonly bedrock: {
        readonly provisionedRequestsPerSecond: number;
        readonly quotaAlarmPercent: number;
        readonly deterministicFallbackEnabled: true;
    };
    readonly cloudFront: {
        readonly immutableBundleCacheSeconds: number;
        readonly activeManifestCacheSeconds: number;
        readonly compressionEnabled: true;
    };
    readonly retry: {
        readonly exponentialBackoff: true;
        readonly fullJitter: true;
        readonly maximumAttempts: number;
    };
}
/** Staging baseline; measured evidence may tune upward but never below these floors. */
export declare const PILOT_CAPACITY_CONFIGURATION: PilotCapacityConfiguration;
export declare function auditPilotCapacityConfiguration(configuration: PilotCapacityConfiguration): readonly string[];
export declare function assertPilotCapacityConfiguration(configuration: PilotCapacityConfiguration): void;
export interface PilotLoadEvidence {
    readonly environment: 'STAGING' | 'LOCAL' | 'PRODUCTION';
    readonly measuredAt: string;
    readonly provenance: {
        readonly runId: string;
        readonly targetOrigin: string;
        readonly k6SummarySha256: string;
        readonly browserCacheSummarySha256: string;
        readonly faultInjectionEnabled: true;
    };
    readonly activeSessions: number;
    readonly sustainedRequestsPerSecond: number;
    readonly sustainedDurationSeconds: number;
    readonly burstRequestsPerSecond: number;
    readonly burstDurationSeconds: number;
    readonly p95: {
        readonly staticMilliseconds: number;
        readonly cachedInteractionMilliseconds: number;
        readonly onlineChatMilliseconds: number;
    };
    readonly sampleCounts: {
        readonly staticRequests: number;
        readonly cachedInteractions: number;
        readonly onlineChatRequests: number;
        readonly provenanceChecks: number;
        readonly fallbackInjections: number;
        readonly replayReconciliations: number;
        readonly expiredReadRejections: number;
        readonly expiredWriteRejections: number;
    };
    readonly correctness: {
        readonly unsupportedFactualOutputs: number;
        readonly expiredStateLeaks: number;
        readonly replayOrderingFailures: number;
        readonly canonicalReconciliationFailures: number;
        readonly fallbackFailures: number;
    };
    readonly droppedIterations: number;
    readonly unexpectedHttpFailures: number;
}
export declare const PilotLoadEvidenceSchema: z.ZodType<PilotLoadEvidence>;
export interface PilotLoadEvidenceAuthorization {
    readonly runId: string;
    readonly targetOrigin: string;
    readonly k6SummarySha256: string;
    readonly browserCacheSummarySha256: string;
    readonly authorizedAt: string;
    readonly authorizationExpiresAt: string;
}
export interface PilotLoadEvaluation {
    readonly passed: boolean;
    readonly violations: readonly string[];
}
/**
 * Requirement 9.3 passes only for complete finite measurements bound to an
 * independently supplied staging authorization and both raw artifact digests.
 */
export declare function evaluatePilotLoadEvidence(input: unknown, authorizationInput?: unknown): PilotLoadEvaluation;
//# sourceMappingURL=pilot-capacity.d.ts.map