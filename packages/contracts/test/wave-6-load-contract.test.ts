import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  PILOT_CAPACITY_CONFIGURATION,
  PILOT_CAPACITY_FLOORS,
  PILOT_LOAD_ENVELOPE,
  assertPilotCapacityConfiguration,
  auditPilotCapacityConfiguration,
  evaluatePilotLoadEvidence,
  type PilotLoadEvidence,
  type PilotLoadEvidenceAuthorization,
} from '../src/index.js';

const capacityJson = JSON.parse(
  readFileSync(new URL('../load/pilot-capacity.json', import.meta.url), 'utf8'),
) as unknown;
const loadScript = readFileSync(
  new URL('../load/companion-chat.k6.js', import.meta.url),
  'utf8',
);
const browserCacheScriptUrl = new URL('../load/browser-cache-profile.mjs', import.meta.url);
const browserCacheScript = readFileSync(browserCacheScriptUrl, 'utf8');
const assemblerScriptUrl = new URL('../load/assemble-pilot-evidence.mjs', import.meta.url);
const assemblerScript = readFileSync(assemblerScriptUrl, 'utf8');

const K6_DIGEST = 'a'.repeat(64);
const BROWSER_DIGEST = 'b'.repeat(64);
const RUN_ID = 'wave6_20260828_run_0001';
const TARGET_ORIGIN = 'https://companion-staging.example';

function passingEvidence(): PilotLoadEvidence {
  return {
    environment: 'STAGING',
    measuredAt: '2026-08-28T12:00:00.000Z',
    provenance: {
      runId: RUN_ID,
      targetOrigin: TARGET_ORIGIN,
      k6SummarySha256: K6_DIGEST,
      browserCacheSummarySha256: BROWSER_DIGEST,
      faultInjectionEnabled: true,
    },
    activeSessions: 1_000,
    sustainedRequestsPerSecond: 100,
    sustainedDurationSeconds: 900,
    burstRequestsPerSecond: 300,
    burstDurationSeconds: 60,
    p95: {
      staticMilliseconds: 1_999,
      cachedInteractionMilliseconds: 1_999,
      onlineChatMilliseconds: 4_999,
    },
    sampleCounts: {
      staticRequests: 40_500,
      cachedInteractions: 40_500,
      onlineChatRequests: 31_500,
      provenanceChecks: 31_500,
      fallbackInjections: 3_150,
      replayReconciliations: 12_600,
      expiredReadRejections: 2_700,
      expiredWriteRejections: 2_700,
    },
    correctness: {
      unsupportedFactualOutputs: 0,
      expiredStateLeaks: 0,
      replayOrderingFailures: 0,
      canonicalReconciliationFailures: 0,
      fallbackFailures: 0,
    },
    droppedIterations: 0,
    unexpectedHttpFailures: 0,
  };
}

function passingAuthorization(): PilotLoadEvidenceAuthorization {
  return {
    runId: RUN_ID,
    targetOrigin: TARGET_ORIGIN,
    k6SummarySha256: K6_DIGEST,
    browserCacheSummarySha256: BROWSER_DIGEST,
    authorizedAt: '2026-08-28T11:00:00.000Z',
    authorizationExpiresAt: '2026-08-28T14:00:00.000Z',
  };
}

describe('Wave 6 pilot capacity configuration', () => {
  it('meets one shared set of headroom floors for storage, throttles, concurrency, caching, quota, and retry', () => {
    assertPilotCapacityConfiguration(PILOT_CAPACITY_CONFIGURATION);
    assert.deepEqual(capacityJson, PILOT_CAPACITY_CONFIGURATION);
    assert.equal(PILOT_LOAD_ENVELOPE.activeSessions, 1_000);
    assert.equal(PILOT_LOAD_ENVELOPE.sustainedRequestsPerSecond, 100);
    assert.equal(PILOT_LOAD_ENVELOPE.sustainedDurationSeconds, 900);
    assert.equal(PILOT_LOAD_ENVELOPE.burstRequestsPerSecond, 300);
    assert.equal(PILOT_LOAD_ENVELOPE.burstDurationSeconds, 60);
    assert.equal(PILOT_CAPACITY_FLOORS.chatReservedConcurrency, 219);
    assert.equal(PILOT_CAPACITY_FLOORS.eventReservedConcurrency, 125);
    assert.equal(PILOT_CAPACITY_FLOORS.bedrockRequestsPerSecond, 44);
  });

  it('fails immediately below every API, Lambda, Bedrock, cache, and fallback floor', () => {
    const violations = auditPilotCapacityConfiguration({
      ...PILOT_CAPACITY_CONFIGURATION,
      apiGateway: { sustainedRatePerSecond: 99, burstCapacity: 299 },
      chatLambda: {
        reservedConcurrency: PILOT_CAPACITY_FLOORS.chatReservedConcurrency - 1,
        bundleCacheEnabled: true,
      },
      eventLambda: {
        reservedConcurrency: PILOT_CAPACITY_FLOORS.eventReservedConcurrency - 1,
      },
      bedrock: {
        provisionedRequestsPerSecond: PILOT_CAPACITY_FLOORS.bedrockRequestsPerSecond - 1,
        quotaAlarmPercent: 100,
        deterministicFallbackEnabled: true,
      },
      cloudFront: {
        immutableBundleCacheSeconds: 60,
        activeManifestCacheSeconds: 61,
        compressionEnabled: true,
      },
      retry: {
        exponentialBackoff: true,
        fullJitter: true,
        maximumAttempts: 0,
      },
    });
    assert.ok(violations.includes('API_SUSTAINED_RATE_BELOW_PILOT_ENVELOPE'));
    assert.ok(violations.includes('API_BURST_CAPACITY_BELOW_PILOT_ENVELOPE'));
    assert.ok(violations.includes('CHAT_CONCURRENCY_BELOW_DERIVED_FLOOR'));
    assert.ok(violations.includes('EVENT_CONCURRENCY_BELOW_REPLAY_FLOOR'));
    assert.ok(violations.includes('BEDROCK_QUOTA_BELOW_CHAT_TRAFFIC_FLOOR'));
    assert.ok(violations.includes('CLOUDFRONT_CACHE_POLICY_OUTSIDE_PILOT_BASELINE'));
  });
});

describe('Wave 6 executable load contract', () => {
  it('defines the full arrival envelope, approved expectations, cached scans, Q&A, replay, expiry reads/writes, and mandatory fallback', () => {
    for (const required of [
      'createSessions(1000',
      "createSessions(100, 'EXPIRED')",
      "executor: 'constant-arrival-rate'",
      'rate: 100',
      "duration: '15m'",
      'rate: 300',
      "duration: '1m'",
      "'scan-burst'",
      "operation: 'chat'",
      "operation: 'offline-replay'",
      "operation: 'expiry-read'",
      "operation: 'expiry-write'",
      '/load-test/expectations?contentVersion=',
      "'If-None-Match': data.exhibitEtags[code]",
      'approved.exactText === fragment.exactText',
      "fragment.locale === 'en'",
      'factualMode && body.fragments.length === 0',
      'canonical.visitedExhibitIds.length === 1',
      'canonical.answers.length === 0',
      'canonical.acceptedFollowUpCount === 0',
      "Date.parse('2026-01-01T00:00:00.000Z')",
      "responseHeader(response, 'X-Companion-Fallback')",
      'ENABLE_FAULT_INJECTION=true is mandatory',
      '/session/state?locator=',
      "eventId: loadUuidV7(occurredAt",
    ]) {
      assert.ok(loadScript.includes(required), `missing load contract: ${required}`);
    }
  });

  it('requires positive operation samples plus latency and zero-correctness-failure thresholds', () => {
    for (const threshold of [
      "companion_static_latency: ['p(95)<2000']",
      "companion_cached_interaction_latency: ['p(95)<2000']",
      "companion_chat_latency: ['p(95)<5000']",
      "cached_interaction_samples: ['count>0']",
      "provenance_validation_samples: ['count>0']",
      "fallback_injection_samples: ['count>0']",
      "replay_reconciliation_samples: ['count>0']",
      "expired_read_rejection_samples: ['count>0']",
      "expired_write_rejection_samples: ['count>0']",
      "unsupported_factual_outputs: ['count==0']",
      "expired_state_leaks: ['count==0']",
      "replay_ordering_failures: ['count==0']",
      "fallback_failures: ['count==0']",
      "dropped_iterations: ['count==0']",
    ]) {
      assert.ok(loadScript.includes(threshold), `missing threshold: ${threshold}`);
    }
  });

  it('provides an executable two-engine offline cache profiler and artifact-derived evidence assembler', () => {
    for (const required of [
      "profiles.push(await profileBrowser('android-chrome'",
      "profiles.push(await profileBrowser('ios-safari'",
      'await context.setOffline(true)',
      "[data-companion-cache-ready=\"true\"]",
      'CACHE_SAMPLES_PER_BROWSER must be an integer of at least 20',
      "cacheMode: 'SERVICE_WORKER_OFFLINE_ROUTE_RELOAD'",
    ]) {
      assert.ok(browserCacheScript.includes(required), `missing browser cache contract: ${required}`);
    }
    for (const required of [
      "createHash('sha256')",
      "finiteMetric(summary, 'companion_static_latency', 'p(95)')",
      'cachedInteractionMilliseconds: browser.aggregate.p95Milliseconds',
      "positiveCount(summary, 'provenance_validation_samples')",
      "positiveCount(summary, 'expired_write_rejection_samples')",
      "['android-chrome', 'ios-safari']",
    ]) {
      assert.ok(assemblerScript.includes(required), `missing evidence assembler contract: ${required}`);
    }

    const directory = mkdtempSync(join(tmpdir(), 'companion-wave6-'));
    try {
      const k6Path = join(directory, 'k6.json');
      const browserPath = join(directory, 'browser.json');
      const outputPath = join(directory, 'evidence.json');
      const countMetric = (count: number) => ({ values: { count } });
      writeFileSync(k6Path, JSON.stringify({
        schemaVersion: '1.0.0',
        measuredAt: '2026-08-28T12:00:00.000Z',
        runId: RUN_ID,
        targetOrigin: TARGET_ORIGIN,
        faultInjectionEnabled: true,
        envelope: {
          activeSessions: 1_000,
          sustainedRequestsPerSecond: 100,
          sustainedDurationSeconds: 900,
          burstRequestsPerSecond: 300,
          burstDurationSeconds: 60,
        },
        summary: {
          metrics: {
            companion_static_latency: { values: { 'p(95)': 1_900 } },
            companion_chat_latency: { values: { 'p(95)': 4_900 } },
            static_request_samples: countMetric(40_500),
            online_chat_samples: countMetric(31_500),
            provenance_validation_samples: countMetric(31_500),
            fallback_injection_samples: countMetric(3_150),
            replay_reconciliation_samples: countMetric(12_600),
            expired_read_rejection_samples: countMetric(2_700),
            expired_write_rejection_samples: countMetric(2_700),
            unsupported_factual_outputs: countMetric(0),
            expired_state_leaks: countMetric(0),
            replay_ordering_failures: countMetric(0),
            canonical_reconciliation_failures: countMetric(0),
            fallback_failures: countMetric(0),
            dropped_iterations: countMetric(0),
            unexpected_http_failures: countMetric(0),
          },
        },
      }));
      writeFileSync(browserPath, JSON.stringify({
        schemaVersion: '1.0.0',
        runId: RUN_ID,
        targetOrigin: TARGET_ORIGIN,
        profiles: [
          { browserId: 'android-chrome', sampleCount: 20 },
          { browserId: 'ios-safari', sampleCount: 20 },
        ],
        aggregate: { sampleCount: 40, p95Milliseconds: 1_800 },
      }));
      execFileSync(process.execPath, [assemblerScriptUrl.pathname], {
        env: {
          ...process.env,
          K6_SUMMARY: k6Path,
          BROWSER_CACHE_SUMMARY: browserPath,
          PILOT_EVIDENCE_OUTPUT: outputPath,
        },
      });
      const assembled = JSON.parse(readFileSync(outputPath, 'utf8')) as PilotLoadEvidence;
      assert.equal(assembled.p95.staticMilliseconds, 1_900);
      assert.equal(assembled.p95.cachedInteractionMilliseconds, 1_800);
      assert.equal(assembled.p95.onlineChatMilliseconds, 4_900);
      assert.equal(assembled.sampleCounts.cachedInteractions, 40);
      assert.match(assembled.provenance.k6SummarySha256, /^[a-f0-9]{64}$/u);
      assert.match(assembled.provenance.browserCacheSummarySha256, /^[a-f0-9]{64}$/u);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('accepts complete finite evidence only when it matches an external target/run/artifact authorization', () => {
    assert.deepEqual(evaluatePilotLoadEvidence(passingEvidence(), passingAuthorization()), {
      passed: true,
      violations: [],
    });

    const unbound = evaluatePilotLoadEvidence(passingEvidence());
    assert.equal(unbound.passed, false);
    assert.ok(unbound.violations.includes('MISSING_AUTHORIZED_EVIDENCE_BINDING'));

    const mismatch = evaluatePilotLoadEvidence(passingEvidence(), {
      ...passingAuthorization(),
      k6SummarySha256: 'c'.repeat(64),
    });
    assert.equal(mismatch.passed, false);
    assert.ok(mismatch.violations.includes('EVIDENCE_ARTIFACT_BINDING_MISMATCH'));
  });

  it('rejects NaN, missing correctness keys, missing positive samples, and local timing evidence', () => {
    const malformedNumber = {
      ...passingEvidence(),
      activeSessions: Number.NaN,
    };
    assert.deepEqual(evaluatePilotLoadEvidence(malformedNumber, passingAuthorization()), {
      passed: false,
      violations: ['MALFORMED_LOAD_EVIDENCE'],
    });

    const missingCorrectness = {
      ...passingEvidence(),
      correctness: {},
    };
    assert.deepEqual(evaluatePilotLoadEvidence(missingCorrectness, passingAuthorization()), {
      passed: false,
      violations: ['MALFORMED_LOAD_EVIDENCE'],
    });

    const noCachedSamples = {
      ...passingEvidence(),
      sampleCounts: { ...passingEvidence().sampleCounts, cachedInteractions: 0 },
    };
    assert.deepEqual(evaluatePilotLoadEvidence(noCachedSamples, passingAuthorization()), {
      passed: false,
      violations: ['MALFORMED_LOAD_EVIDENCE'],
    });

    const failed = evaluatePilotLoadEvidence({
      ...passingEvidence(),
      environment: 'LOCAL',
      activeSessions: 999,
      p95: {
        staticMilliseconds: 2_000,
        cachedInteractionMilliseconds: 2_001,
        onlineChatMilliseconds: 5_000,
      },
      correctness: {
        ...passingEvidence().correctness,
        expiredStateLeaks: 1,
      },
      droppedIterations: 1,
    }, passingAuthorization());
    assert.equal(failed.passed, false);
    assert.ok(failed.violations.includes('EVIDENCE_NOT_FROM_STAGING'));
    assert.ok(failed.violations.includes('ACTIVE_SESSION_ENVELOPE_NOT_REACHED'));
    assert.ok(failed.violations.includes('STATIC_P95_EXCEEDED'));
    assert.ok(failed.violations.includes('CACHED_INTERACTION_P95_EXCEEDED'));
    assert.ok(failed.violations.includes('ONLINE_CHAT_P95_EXCEEDED'));
    assert.ok(failed.violations.includes('CORRECTNESS_FAILURE:expiredStateLeaks'));
    assert.ok(failed.violations.includes('DROPPED_LOAD_ITERATIONS'));
  });
});
