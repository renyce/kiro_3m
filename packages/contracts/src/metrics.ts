import {
  serializePrivacySafeRecord,
  type PrivacySafeRecord,
} from './observability-redaction.js';

export type CompanionChatMetricName =
  | 'chat.correctness'
  | 'chat.fallback'
  | 'chat.quota'
  | 'chat.latency'
  | 'chat.cache'
  | 'chat.sync'
  | 'chat.expiry_rejection';

export const METRIC_DIMENSION_FIELDS = Object.freeze([
  'operation',
  'outcome',
  'intent',
  'fallbackMode',
  'circuitState',
  'quotaState',
  'cacheStatus',
  'syncOutcome',
  'rejectionReason',
  'contentVersion',
  'locale',
] as const);

export interface CompanionChatMetric {
  readonly name: CompanionChatMetricName;
  readonly value: number;
  readonly unit: 'Count' | 'Milliseconds';
  readonly occurredAt: string;
  readonly dimensions: PrivacySafeRecord;
}

export interface CompanionChatMetricSink {
  emit(metric: CompanionChatMetric): void | Promise<void>;
}

export interface MetricClock {
  now(): Date;
}

export class CompanionChatMetrics {
  constructor(
    private readonly sink: CompanionChatMetricSink,
    private readonly clock: MetricClock = { now: () => new Date() },
  ) {}

  recordCorrectness(
    outcome: 'DIRECT' | 'CLOSEST' | 'UNAVAILABLE' | 'SAFETY_REDIRECT' | 'VALIDATION_REJECTED',
    dimensions: Readonly<Record<string, unknown>> = {},
  ): void | Promise<void> {
    return this.emitCount('chat.correctness', { ...dimensions, outcome });
  }

  recordFallback(
    fallbackMode: 'NONE' | 'DETERMINISTIC' | 'VERIFIED_UNAVAILABLE',
    circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN',
  ): void | Promise<void> {
    return this.emitCount('chat.fallback', { fallbackMode, circuitState });
  }

  recordQuota(quotaState: 'AVAILABLE' | 'THROTTLED' | 'EXHAUSTED'): void | Promise<void> {
    return this.emitCount('chat.quota', { quotaState });
  }

  recordCache(cacheStatus: 'HIT' | 'MISS' | 'STALE'): void | Promise<void> {
    return this.emitCount('chat.cache', { cacheStatus });
  }

  recordSync(syncOutcome: 'SUCCEEDED' | 'RETRIED' | 'REJECTED'): void | Promise<void> {
    return this.emitCount('chat.sync', { syncOutcome });
  }

  recordExpiryRejection(operation: 'READ' | 'MUTATION'): void | Promise<void> {
    return this.emitCount('chat.expiry_rejection', {
      operation,
      rejectionReason: 'SESSION_EXPIRED',
    });
  }

  emitCount(
    name: Exclude<CompanionChatMetricName, 'chat.latency'>,
    dimensions: Readonly<Record<string, unknown>>,
    value = 1,
  ): void | Promise<void> {
    return this.emit(name, value, 'Count', dimensions);
  }

  emitLatency(
    milliseconds: number,
    dimensions: Readonly<Record<string, unknown>>,
  ): void | Promise<void> {
    return this.emit('chat.latency', milliseconds, 'Milliseconds', dimensions);
  }

  private emit(
    name: CompanionChatMetricName,
    value: number,
    unit: 'Count' | 'Milliseconds',
    dimensions: Readonly<Record<string, unknown>>,
  ): void | Promise<void> {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError('Metric value must be a non-negative finite number');
    }
    const safeDimensions = serializePrivacySafeRecord(
      dimensions,
      METRIC_DIMENSION_FIELDS,
    );
    return this.sink.emit(
      Object.freeze({
        name,
        value,
        unit,
        occurredAt: this.clock.now().toISOString(),
        dimensions: safeDimensions,
      }),
    );
  }
}
