import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const k6Path = resolve(process.env.K6_SUMMARY || 'load/results/pilot-summary.json');
const browserPath = resolve(
  process.env.BROWSER_CACHE_SUMMARY || 'load/results/browser-cache-summary.json',
);
const outputPath = resolve(process.env.PILOT_EVIDENCE_OUTPUT || 'load/results/pilot-evidence.json');

async function readArtifact(path) {
  const bytes = await readFile(path);
  return {
    digest: createHash('sha256').update(bytes).digest('hex'),
    value: JSON.parse(bytes.toString('utf8')),
  };
}

function finiteMetric(summary, name, valueName) {
  const value = summary.metrics?.[name]?.values?.[valueName];
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Missing finite k6 metric ${name}.${valueName}`);
  }
  return value;
}

function positiveCount(summary, name) {
  const value = finiteMetric(summary, name, 'count');
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`k6 metric ${name}.count must be a positive integer`);
  }
  return value;
}

const k6Artifact = await readArtifact(k6Path);
const browserArtifact = await readArtifact(browserPath);
const k6 = k6Artifact.value;
const browser = browserArtifact.value;
if (k6.schemaVersion !== '1.0.0' || browser.schemaVersion !== '1.0.0') {
  throw new Error('Unsupported load evidence artifact schema');
}
if (!k6.runId || k6.runId !== browser.runId || k6.targetOrigin !== browser.targetOrigin) {
  throw new Error('k6 and browser artifacts must bind to the same run and target');
}
if (k6.faultInjectionEnabled !== true) throw new Error('k6 fault injection evidence is required');
if (!Array.isArray(browser.profiles) ||
    !['android-chrome', 'ios-safari'].every((id) =>
      browser.profiles.some((profile) => profile.browserId === id && profile.sampleCount >= 20))) {
  throw new Error('Both mobile browser cache profiles require at least 20 samples');
}
if (!Number.isFinite(browser.aggregate?.p95Milliseconds) ||
    !Number.isInteger(browser.aggregate?.sampleCount) || browser.aggregate.sampleCount <= 0) {
  throw new Error('Browser cache artifact has invalid aggregate measurements');
}

const summary = k6.summary;
const evidence = {
  environment: 'STAGING',
  measuredAt: k6.measuredAt,
  provenance: {
    runId: k6.runId,
    targetOrigin: k6.targetOrigin,
    k6SummarySha256: k6Artifact.digest,
    browserCacheSummarySha256: browserArtifact.digest,
    faultInjectionEnabled: true,
  },
  activeSessions: k6.envelope.activeSessions,
  sustainedRequestsPerSecond: k6.envelope.sustainedRequestsPerSecond,
  sustainedDurationSeconds: k6.envelope.sustainedDurationSeconds,
  burstRequestsPerSecond: k6.envelope.burstRequestsPerSecond,
  burstDurationSeconds: k6.envelope.burstDurationSeconds,
  p95: {
    staticMilliseconds: finiteMetric(summary, 'companion_static_latency', 'p(95)'),
    cachedInteractionMilliseconds: browser.aggregate.p95Milliseconds,
    onlineChatMilliseconds: finiteMetric(summary, 'companion_chat_latency', 'p(95)'),
  },
  sampleCounts: {
    staticRequests: positiveCount(summary, 'static_request_samples'),
    cachedInteractions: browser.aggregate.sampleCount,
    onlineChatRequests: positiveCount(summary, 'online_chat_samples'),
    provenanceChecks: positiveCount(summary, 'provenance_validation_samples'),
    fallbackInjections: positiveCount(summary, 'fallback_injection_samples'),
    replayReconciliations: positiveCount(summary, 'replay_reconciliation_samples'),
    expiredReadRejections: positiveCount(summary, 'expired_read_rejection_samples'),
    expiredWriteRejections: positiveCount(summary, 'expired_write_rejection_samples'),
  },
  correctness: {
    unsupportedFactualOutputs: finiteMetric(summary, 'unsupported_factual_outputs', 'count'),
    expiredStateLeaks: finiteMetric(summary, 'expired_state_leaks', 'count'),
    replayOrderingFailures: finiteMetric(summary, 'replay_ordering_failures', 'count'),
    canonicalReconciliationFailures: finiteMetric(
      summary,
      'canonical_reconciliation_failures',
      'count',
    ),
    fallbackFailures: finiteMetric(summary, 'fallback_failures', 'count'),
  },
  droppedIterations: finiteMetric(summary, 'dropped_iterations', 'count'),
  unexpectedHttpFailures: finiteMetric(summary, 'unexpected_http_failures', 'count'),
};
await writeFile(outputPath, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({
  evidencePath: outputPath,
  authorizationRequest: {
    runId: evidence.provenance.runId,
    targetOrigin: evidence.provenance.targetOrigin,
    k6SummarySha256: evidence.provenance.k6SummarySha256,
    browserCacheSummarySha256: evidence.provenance.browserCacheSummarySha256,
  },
}, null, 2));
