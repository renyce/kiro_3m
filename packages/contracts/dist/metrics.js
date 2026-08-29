import { serializePrivacySafeRecord, } from './observability-redaction.js';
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
]);
export class CompanionChatMetrics {
    sink;
    clock;
    constructor(sink, clock = { now: () => new Date() }) {
        this.sink = sink;
        this.clock = clock;
    }
    recordCorrectness(outcome, dimensions = {}) {
        return this.emitCount('chat.correctness', { ...dimensions, outcome });
    }
    recordFallback(fallbackMode, circuitState) {
        return this.emitCount('chat.fallback', { fallbackMode, circuitState });
    }
    recordQuota(quotaState) {
        return this.emitCount('chat.quota', { quotaState });
    }
    recordCache(cacheStatus) {
        return this.emitCount('chat.cache', { cacheStatus });
    }
    recordSync(syncOutcome) {
        return this.emitCount('chat.sync', { syncOutcome });
    }
    recordExpiryRejection(operation) {
        return this.emitCount('chat.expiry_rejection', {
            operation,
            rejectionReason: 'SESSION_EXPIRED',
        });
    }
    emitCount(name, dimensions, value = 1) {
        return this.emit(name, value, 'Count', dimensions);
    }
    emitLatency(milliseconds, dimensions) {
        return this.emit('chat.latency', milliseconds, 'Milliseconds', dimensions);
    }
    emit(name, value, unit, dimensions) {
        if (!Number.isFinite(value) || value < 0) {
            throw new RangeError('Metric value must be a non-negative finite number');
        }
        const safeDimensions = serializePrivacySafeRecord(dimensions, METRIC_DIMENSION_FIELDS);
        return this.sink.emit(Object.freeze({
            name,
            value,
            unit,
            occurredAt: this.clock.now().toISOString(),
            dimensions: safeDimensions,
        }));
    }
}
//# sourceMappingURL=metrics.js.map