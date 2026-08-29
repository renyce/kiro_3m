import { type PrivacySafeRecord } from './observability-redaction.js';
export type CompanionChatMetricName = 'chat.correctness' | 'chat.fallback' | 'chat.quota' | 'chat.latency' | 'chat.cache' | 'chat.sync' | 'chat.expiry_rejection';
export declare const METRIC_DIMENSION_FIELDS: readonly ["operation", "outcome", "intent", "fallbackMode", "circuitState", "quotaState", "cacheStatus", "syncOutcome", "rejectionReason", "contentVersion", "locale"];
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
export declare class CompanionChatMetrics {
    private readonly sink;
    private readonly clock;
    constructor(sink: CompanionChatMetricSink, clock?: MetricClock);
    recordCorrectness(outcome: 'DIRECT' | 'CLOSEST' | 'UNAVAILABLE' | 'SAFETY_REDIRECT' | 'VALIDATION_REJECTED', dimensions?: Readonly<Record<string, unknown>>): void | Promise<void>;
    recordFallback(fallbackMode: 'NONE' | 'DETERMINISTIC' | 'VERIFIED_UNAVAILABLE', circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN'): void | Promise<void>;
    recordQuota(quotaState: 'AVAILABLE' | 'THROTTLED' | 'EXHAUSTED'): void | Promise<void>;
    recordCache(cacheStatus: 'HIT' | 'MISS' | 'STALE'): void | Promise<void>;
    recordSync(syncOutcome: 'SUCCEEDED' | 'RETRIED' | 'REJECTED'): void | Promise<void>;
    recordExpiryRejection(operation: 'READ' | 'MUTATION'): void | Promise<void>;
    emitCount(name: Exclude<CompanionChatMetricName, 'chat.latency'>, dimensions: Readonly<Record<string, unknown>>, value?: number): void | Promise<void>;
    emitLatency(milliseconds: number, dimensions: Readonly<Record<string, unknown>>): void | Promise<void>;
    private emit;
}
//# sourceMappingURL=metrics.d.ts.map