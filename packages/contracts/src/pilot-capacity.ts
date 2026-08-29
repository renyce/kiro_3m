import { z } from 'zod';

export const PILOT_LOAD_ENVELOPE = Object.freeze({
  activeSessions: 1_000,
  sustainedRequestsPerSecond: 100,
  sustainedDurationSeconds: 15 * 60,
  burstRequestsPerSecond: 300,
  burstDurationSeconds: 60,
  staticAndCachedP95Milliseconds: 2_000,
  onlineChatP95Milliseconds: 5_000,
  assumedChatTrafficShare: 0.35,
  concurrencyHeadroom: 1.25,
});

const minimumChatRequestsPerSecond = Math.ceil(
  PILOT_LOAD_ENVELOPE.sustainedRequestsPerSecond *
    PILOT_LOAD_ENVELOPE.assumedChatTrafficShare,
);
const minimumChatConcurrency = Math.ceil(
  minimumChatRequestsPerSecond *
    (PILOT_LOAD_ENVELOPE.onlineChatP95Milliseconds / 1_000) *
    PILOT_LOAD_ENVELOPE.concurrencyHeadroom,
);

export const PILOT_CAPACITY_FLOORS = Object.freeze({
  chatReservedConcurrency: minimumChatConcurrency,
  eventReservedConcurrency: Math.ceil(
    PILOT_LOAD_ENVELOPE.sustainedRequestsPerSecond * PILOT_LOAD_ENVELOPE.concurrencyHeadroom,
  ),
  bedrockRequestsPerSecond: Math.ceil(
    minimumChatRequestsPerSecond * PILOT_LOAD_ENVELOPE.concurrencyHeadroom,
  ),
});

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
export const PILOT_CAPACITY_CONFIGURATION: PilotCapacityConfiguration = Object.freeze({
  environment: 'STAGING',
  dynamoDbBillingMode: 'PAY_PER_REQUEST',
  apiGateway: Object.freeze({
    sustainedRatePerSecond: PILOT_LOAD_ENVELOPE.sustainedRequestsPerSecond,
    burstCapacity: PILOT_LOAD_ENVELOPE.burstRequestsPerSecond,
  }),
  chatLambda: Object.freeze({
    reservedConcurrency: PILOT_CAPACITY_FLOORS.chatReservedConcurrency,
    bundleCacheEnabled: true,
  }),
  eventLambda: Object.freeze({
    reservedConcurrency: PILOT_CAPACITY_FLOORS.eventReservedConcurrency,
  }),
  bedrock: Object.freeze({
    provisionedRequestsPerSecond: PILOT_CAPACITY_FLOORS.bedrockRequestsPerSecond,
    quotaAlarmPercent: 80,
    deterministicFallbackEnabled: true,
  }),
  cloudFront: Object.freeze({
    immutableBundleCacheSeconds: 31_536_000,
    activeManifestCacheSeconds: 60,
    compressionEnabled: true,
  }),
  retry: Object.freeze({
    exponentialBackoff: true,
    fullJitter: true,
    maximumAttempts: 3,
  }),
});

export function auditPilotCapacityConfiguration(
  configuration: PilotCapacityConfiguration,
): readonly string[] {
  const violations: string[] = [];
  if (configuration.environment !== 'STAGING') violations.push('LOAD_TARGET_MUST_BE_STAGING');
  if (configuration.dynamoDbBillingMode !== 'PAY_PER_REQUEST') {
    violations.push('DYNAMODB_MUST_USE_ON_DEMAND_CAPACITY');
  }
  if (
    configuration.apiGateway.sustainedRatePerSecond <
    PILOT_LOAD_ENVELOPE.sustainedRequestsPerSecond
  ) {
    violations.push('API_SUSTAINED_RATE_BELOW_PILOT_ENVELOPE');
  }
  if (configuration.apiGateway.burstCapacity < PILOT_LOAD_ENVELOPE.burstRequestsPerSecond) {
    violations.push('API_BURST_CAPACITY_BELOW_PILOT_ENVELOPE');
  }
  if (
    configuration.chatLambda.reservedConcurrency <
    PILOT_CAPACITY_FLOORS.chatReservedConcurrency
  ) {
    violations.push('CHAT_CONCURRENCY_BELOW_DERIVED_FLOOR');
  }
  if (!configuration.chatLambda.bundleCacheEnabled) {
    violations.push('CHAT_BUNDLE_CACHE_DISABLED');
  }
  if (
    configuration.eventLambda.reservedConcurrency <
    PILOT_CAPACITY_FLOORS.eventReservedConcurrency
  ) {
    violations.push('EVENT_CONCURRENCY_BELOW_REPLAY_FLOOR');
  }
  if (
    configuration.bedrock.provisionedRequestsPerSecond <
    PILOT_CAPACITY_FLOORS.bedrockRequestsPerSecond
  ) {
    violations.push('BEDROCK_QUOTA_BELOW_CHAT_TRAFFIC_FLOOR');
  }
  if (
    configuration.bedrock.quotaAlarmPercent <= 0 ||
    configuration.bedrock.quotaAlarmPercent >= 100
  ) {
    violations.push('INVALID_BEDROCK_QUOTA_ALARM');
  }
  if (!configuration.bedrock.deterministicFallbackEnabled) {
    violations.push('DETERMINISTIC_BEDROCK_FALLBACK_DISABLED');
  }
  if (
    configuration.cloudFront.immutableBundleCacheSeconds < 31_536_000 ||
    configuration.cloudFront.activeManifestCacheSeconds > 60 ||
    !configuration.cloudFront.compressionEnabled
  ) {
    violations.push('CLOUDFRONT_CACHE_POLICY_OUTSIDE_PILOT_BASELINE');
  }
  if (
    !configuration.retry.exponentialBackoff ||
    !configuration.retry.fullJitter ||
    configuration.retry.maximumAttempts < 1
  ) {
    violations.push('INVALID_RETRY_POLICY');
  }
  return Object.freeze(violations);
}

export function assertPilotCapacityConfiguration(
  configuration: PilotCapacityConfiguration,
): void {
  const violations = auditPilotCapacityConfiguration(configuration);
  if (violations.length > 0) {
    throw new Error(`Pilot capacity configuration failed: ${violations.join(', ')}`);
  }
}

const finiteNonNegative = z.number().finite().nonnegative();
const positiveSampleCount = z.number().int().positive();
const sha256Digest = z.string().regex(/^[a-f0-9]{64}$/u);
const runIdentifier = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{15,127}$/u);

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

export const PilotLoadEvidenceSchema: z.ZodType<PilotLoadEvidence> = z.strictObject({
  environment: z.enum(['STAGING', 'LOCAL', 'PRODUCTION']),
  measuredAt: z.string().min(1),
  provenance: z.strictObject({
    runId: runIdentifier,
    targetOrigin: z.string().url(),
    k6SummarySha256: sha256Digest,
    browserCacheSummarySha256: sha256Digest,
    faultInjectionEnabled: z.literal(true),
  }),
  activeSessions: finiteNonNegative,
  sustainedRequestsPerSecond: finiteNonNegative,
  sustainedDurationSeconds: finiteNonNegative,
  burstRequestsPerSecond: finiteNonNegative,
  burstDurationSeconds: finiteNonNegative,
  p95: z.strictObject({
    staticMilliseconds: finiteNonNegative,
    cachedInteractionMilliseconds: finiteNonNegative,
    onlineChatMilliseconds: finiteNonNegative,
  }),
  sampleCounts: z.strictObject({
    staticRequests: positiveSampleCount,
    cachedInteractions: positiveSampleCount,
    onlineChatRequests: positiveSampleCount,
    provenanceChecks: positiveSampleCount,
    fallbackInjections: positiveSampleCount,
    replayReconciliations: positiveSampleCount,
    expiredReadRejections: positiveSampleCount,
    expiredWriteRejections: positiveSampleCount,
  }),
  correctness: z.strictObject({
    unsupportedFactualOutputs: z.number().int().nonnegative(),
    expiredStateLeaks: z.number().int().nonnegative(),
    replayOrderingFailures: z.number().int().nonnegative(),
    canonicalReconciliationFailures: z.number().int().nonnegative(),
    fallbackFailures: z.number().int().nonnegative(),
  }),
  droppedIterations: z.number().int().nonnegative(),
  unexpectedHttpFailures: z.number().int().nonnegative(),
});

export interface PilotLoadEvidenceAuthorization {
  readonly runId: string;
  readonly targetOrigin: string;
  readonly k6SummarySha256: string;
  readonly browserCacheSummarySha256: string;
  readonly authorizedAt: string;
  readonly authorizationExpiresAt: string;
}

const PilotLoadEvidenceAuthorizationSchema: z.ZodType<PilotLoadEvidenceAuthorization> =
  z.strictObject({
    runId: runIdentifier,
    targetOrigin: z.string().url(),
    k6SummarySha256: sha256Digest,
    browserCacheSummarySha256: sha256Digest,
    authorizedAt: z.string().min(1),
    authorizationExpiresAt: z.string().min(1),
  });

export interface PilotLoadEvaluation {
  readonly passed: boolean;
  readonly violations: readonly string[];
}

function isRemoteHttpsOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    return url.protocol === 'https:' &&
      url.origin === value &&
      url.username === '' &&
      url.password === '' &&
      hostname !== 'localhost' &&
      hostname !== '127.0.0.1' &&
      hostname !== '::1' &&
      !hostname.endsWith('.local');
  } catch {
    return false;
  }
}

/**
 * Requirement 9.3 passes only for complete finite measurements bound to an
 * independently supplied staging authorization and both raw artifact digests.
 */
export function evaluatePilotLoadEvidence(
  input: unknown,
  authorizationInput?: unknown,
): PilotLoadEvaluation {
  const parsedEvidence = PilotLoadEvidenceSchema.safeParse(input);
  if (!parsedEvidence.success) {
    return Object.freeze({
      passed: false,
      violations: Object.freeze(['MALFORMED_LOAD_EVIDENCE']),
    });
  }
  const evidence = parsedEvidence.data;
  const violations: string[] = [];
  const parsedAuthorization = PilotLoadEvidenceAuthorizationSchema.safeParse(authorizationInput);

  if (evidence.environment !== 'STAGING') violations.push('EVIDENCE_NOT_FROM_STAGING');
  if (!Number.isFinite(Date.parse(evidence.measuredAt))) violations.push('INVALID_MEASUREMENT_TIME');
  if (!isRemoteHttpsOrigin(evidence.provenance.targetOrigin)) {
    violations.push('INVALID_STAGING_TARGET_ORIGIN');
  }
  if (!parsedAuthorization.success) {
    violations.push('MISSING_AUTHORIZED_EVIDENCE_BINDING');
  } else {
    const authorization = parsedAuthorization.data;
    const authorizedAt = Date.parse(authorization.authorizedAt);
    const authorizationExpiresAt = Date.parse(authorization.authorizationExpiresAt);
    const measuredAt = Date.parse(evidence.measuredAt);
    if (
      !Number.isFinite(authorizedAt) ||
      !Number.isFinite(authorizationExpiresAt) ||
      authorizationExpiresAt <= authorizedAt
    ) {
      violations.push('INVALID_EVIDENCE_AUTHORIZATION_WINDOW');
    } else if (measuredAt < authorizedAt || measuredAt > authorizationExpiresAt) {
      violations.push('MEASUREMENT_OUTSIDE_AUTHORIZATION_WINDOW');
    }
    if (
      authorization.runId !== evidence.provenance.runId ||
      authorization.targetOrigin !== evidence.provenance.targetOrigin ||
      authorization.k6SummarySha256 !== evidence.provenance.k6SummarySha256 ||
      authorization.browserCacheSummarySha256 !==
        evidence.provenance.browserCacheSummarySha256
    ) {
      violations.push('EVIDENCE_ARTIFACT_BINDING_MISMATCH');
    }
  }

  if (evidence.activeSessions < PILOT_LOAD_ENVELOPE.activeSessions) {
    violations.push('ACTIVE_SESSION_ENVELOPE_NOT_REACHED');
  }
  if (
    evidence.sustainedRequestsPerSecond < PILOT_LOAD_ENVELOPE.sustainedRequestsPerSecond ||
    evidence.sustainedDurationSeconds < PILOT_LOAD_ENVELOPE.sustainedDurationSeconds
  ) {
    violations.push('SUSTAINED_ENVELOPE_NOT_REACHED');
  }
  if (
    evidence.burstRequestsPerSecond < PILOT_LOAD_ENVELOPE.burstRequestsPerSecond ||
    evidence.burstDurationSeconds < PILOT_LOAD_ENVELOPE.burstDurationSeconds
  ) {
    violations.push('BURST_ENVELOPE_NOT_REACHED');
  }
  if (evidence.p95.staticMilliseconds >= PILOT_LOAD_ENVELOPE.staticAndCachedP95Milliseconds) {
    violations.push('STATIC_P95_EXCEEDED');
  }
  if (
    evidence.p95.cachedInteractionMilliseconds >=
    PILOT_LOAD_ENVELOPE.staticAndCachedP95Milliseconds
  ) {
    violations.push('CACHED_INTERACTION_P95_EXCEEDED');
  }
  if (evidence.p95.onlineChatMilliseconds >= PILOT_LOAD_ENVELOPE.onlineChatP95Milliseconds) {
    violations.push('ONLINE_CHAT_P95_EXCEEDED');
  }
  for (const [name, value] of Object.entries(evidence.correctness)) {
    if (value !== 0) violations.push(`CORRECTNESS_FAILURE:${name}`);
  }
  if (evidence.droppedIterations !== 0) violations.push('DROPPED_LOAD_ITERATIONS');
  if (evidence.unexpectedHttpFailures !== 0) violations.push('UNEXPECTED_HTTP_FAILURES');
  return Object.freeze({
    passed: violations.length === 0,
    violations: Object.freeze(violations),
  });
}
