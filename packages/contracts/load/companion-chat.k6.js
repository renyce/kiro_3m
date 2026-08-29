import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || '').replace(/\/$/u, '');
const LOAD_AUTH_TOKEN = __ENV.LOAD_AUTH_TOKEN;
const EXHIBIT_CODES = (__ENV.EXHIBIT_CODES || '').split(',').filter(Boolean);
const CONTENT_VERSION = __ENV.CONTENT_VERSION;
const RUN_ID = __ENV.RUN_ID;
const ENABLE_FAULT_INJECTION = __ENV.ENABLE_FAULT_INJECTION === 'true';

const staticLatency = new Trend('companion_static_latency', true);
const cachedInteractionLatency = new Trend('companion_cached_interaction_latency', true);
const chatLatency = new Trend('companion_chat_latency', true);
const staticRequestSamples = new Counter('static_request_samples');
const cachedInteractionSamples = new Counter('cached_interaction_samples');
const onlineChatSamples = new Counter('online_chat_samples');
const provenanceValidationSamples = new Counter('provenance_validation_samples');
const fallbackInjectionSamples = new Counter('fallback_injection_samples');
const replayReconciliationSamples = new Counter('replay_reconciliation_samples');
const expiredReadRejectionSamples = new Counter('expired_read_rejection_samples');
const expiredWriteRejectionSamples = new Counter('expired_write_rejection_samples');
const unsupportedFactualOutputs = new Counter('unsupported_factual_outputs');
const expiredStateLeaks = new Counter('expired_state_leaks');
const replayOrderingFailures = new Counter('replay_ordering_failures');
const canonicalReconciliationFailures = new Counter('canonical_reconciliation_failures');
const fallbackFailures = new Counter('fallback_failures');
const unexpectedHttpFailures = new Counter('unexpected_http_failures');

export const options = {
  setupTimeout: '5m',
  scenarios: {
    sustained_pilot: {
      executor: 'constant-arrival-rate',
      exec: 'mixedPilotTraffic',
      rate: 100,
      timeUnit: '1s',
      duration: '15m',
      preAllocatedVUs: 250,
      maxVUs: 1000,
    },
    scan_burst: {
      executor: 'constant-arrival-rate',
      exec: 'scanBurst',
      startTime: '16m',
      rate: 300,
      timeUnit: '1s',
      duration: '1m',
      preAllocatedVUs: 300,
      maxVUs: 1000,
    },
  },
  thresholds: {
    companion_static_latency: ['p(95)<2000'],
    companion_cached_interaction_latency: ['p(95)<2000'],
    companion_chat_latency: ['p(95)<5000'],
    static_request_samples: ['count>0'],
    cached_interaction_samples: ['count>0'],
    online_chat_samples: ['count>0'],
    provenance_validation_samples: ['count>0'],
    fallback_injection_samples: ['count>0'],
    replay_reconciliation_samples: ['count>0'],
    expired_read_rejection_samples: ['count>0'],
    expired_write_rejection_samples: ['count>0'],
    unsupported_factual_outputs: ['count==0'],
    expired_state_leaks: ['count==0'],
    replay_ordering_failures: ['count==0'],
    canonical_reconciliation_failures: ['count==0'],
    fallback_failures: ['count==0'],
    unexpected_http_failures: ['count==0'],
    dropped_iterations: ['count==0'],
  },
};

function headers(extra = {}) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${LOAD_AUTH_TOKEN}`,
    'X-Companion-Load-Test': 'wave-6-staging-only',
    'X-Companion-Load-Run': RUN_ID,
    ...extra,
  };
}

function responseHeader(response, name) {
  return response.headers[name] || response.headers[name.toLowerCase()] || '';
}

function requireConfiguration() {
  let target;
  try {
    target = new URL(BASE_URL);
  } catch {
    fail('BASE_URL must be an authorized HTTPS staging origin');
  }
  if (target.protocol !== 'https:' || target.origin !== BASE_URL) {
    fail('BASE_URL must be an authorized HTTPS staging origin with no path');
  }
  if (!LOAD_AUTH_TOKEN) fail('LOAD_AUTH_TOKEN is required');
  if (!CONTENT_VERSION) fail('CONTENT_VERSION is required');
  if (!RUN_ID || !/^[A-Za-z0-9][A-Za-z0-9_-]{15,127}$/u.test(RUN_ID)) {
    fail('RUN_ID must be a unique 16-128 character release-run identifier');
  }
  if (EXHIBIT_CODES.length < 2) fail('EXHIBIT_CODES must contain at least two approved opaque codes');
  if (!ENABLE_FAULT_INJECTION) fail('ENABLE_FAULT_INJECTION=true is mandatory for release evidence');
}

function createSessions(count, state) {
  const sessions = [];
  for (let offset = 0; offset < count; offset += 100) {
    const batchSize = Math.min(100, count - offset);
    const requests = Array.from({ length: batchSize }, (_, index) => ({
      method: 'POST',
      url: `${BASE_URL}/load-test/sessions`,
      body: JSON.stringify({
        cohort: `${state.toLowerCase()}-${offset + index}`,
        state,
        lifetimeHours: state === 'ACTIVE' ? 48 : 0,
      }),
      params: { headers: headers(), tags: { operation: `session-setup-${state.toLowerCase()}` } },
    }));
    const responses = http.batch(requests);
    for (const response of responses) {
      if (response.status !== 201) fail(`${state} session setup failed with ${response.status}`);
      const body = response.json();
      if (!body.locator || !body.sessionId || !body.expiresAt) {
        fail(`${state} session setup returned an invalid contract`);
      }
      sessions.push(body);
    }
  }
  return sessions;
}

export function setup() {
  requireConfiguration();
  const sessions = createSessions(1000, 'ACTIVE');
  const expiredSessions = createSessions(100, 'EXPIRED');
  const expectationResponse = http.get(
    `${BASE_URL}/load-test/expectations?contentVersion=${encodeURIComponent(CONTENT_VERSION)}`,
    { headers: headers(), tags: { operation: 'approved-expectations-setup' } },
  );
  if (expectationResponse.status !== 200) {
    fail(`Approved expectation setup failed with ${expectationResponse.status}`);
  }
  const expectations = expectationResponse.json();
  if (expectations.contentVersion !== CONTENT_VERSION || !expectations.exhibits ||
      EXHIBIT_CODES.some((code) => !expectations.exhibits[code])) {
    fail('Approved expectation setup returned an invalid content-version contract');
  }

  const exhibitEtags = {};
  for (const code of EXHIBIT_CODES) {
    const response = http.get(`${BASE_URL}/e/${code}`, {
      headers: headers(),
      tags: { operation: 'exhibit-cache-setup' },
    });
    const etag = responseHeader(response, 'ETag') || responseHeader(response, 'Etag');
    if (response.status !== 200 || !etag || !response.body.includes(code)) {
      fail(`Exhibit cache setup failed for ${code}`);
    }
    exhibitEtags[code] = etag;
  }
  return { sessions, expiredSessions, expectations, exhibitEtags };
}

function sessionFor(data) {
  return data.sessions[exec.scenario.iterationInTest % data.sessions.length];
}

function expiredSessionFor(data) {
  return data.expiredSessions[exec.scenario.iterationInTest % data.expiredSessions.length];
}

function exhibitFor(iteration) {
  return iteration % 10 < 8
    ? EXHIBIT_CODES[0]
    : EXHIBIT_CODES[1 + (iteration % (EXHIBIT_CODES.length - 1))];
}

function scan(data, burst = false) {
  const code = exhibitFor(exec.scenario.iterationInTest);
  const response = http.get(`${BASE_URL}/e/${code}`, {
    headers: headers({ 'If-None-Match': data.exhibitEtags[code] }),
    tags: { operation: burst ? 'scan-burst' : 'scan', exhibit: code === EXHIBIT_CODES[0] ? 'hot' : 'normal' },
  });
  staticLatency.add(response.timings.duration);
  staticRequestSamples.add(1);
  if (response.status === 304) {
    cachedInteractionLatency.add(response.timings.duration);
    cachedInteractionSamples.add(1);
  }
  if (!check(response, {
    'scan validates the exact approved cached exhibit': (value) => value.status === 304,
  })) unexpectedHttpFailures.add(1);
}

function approvedChatResponse(body, expectation, session) {
  if (!['DIRECT', 'CLOSEST', 'UNAVAILABLE', 'SAFETY_REDIRECT'].includes(body.mode) ||
      !Array.isArray(body.fragments) || body.generatedAnswer !== undefined ||
      body.exhibitId !== expectation.exhibitId || body.contentVersion !== CONTENT_VERSION ||
      body.locale !== 'en' || body.expiresAt !== session.expiresAt ||
      !expectation.wrapperIds.includes(body.wrapperId)) return false;
  const factualMode = body.mode === 'DIRECT' || body.mode === 'CLOSEST';
  if ((factualMode && body.fragments.length === 0) ||
      (!factualMode && body.fragments.length !== 0)) return false;
  return body.fragments.every((fragment) => fragment.locale === 'en' &&
    expectation.approvedFragments.some(
      (approved) => approved.factId === fragment.factId &&
        approved.variant === fragment.variant && approved.textKey === fragment.textKey &&
        approved.exactText === fragment.exactText,
    ));
}

function chat(data) {
  const session = sessionFor(data);
  const code = exhibitFor(exec.scenario.iterationInTest);
  const injectFailure = exec.scenario.iterationInTest % 10 === 0;
  if (injectFailure) fallbackInjectionSamples.add(1);
  const response = http.post(`${BASE_URL}/chat`, JSON.stringify({
    locator: session.locator,
    opaqueExhibitCode: code,
    question: 'Where does this animal rest?',
    depth: 'GENERAL',
  }), {
    headers: headers(injectFailure ? { 'X-Load-Fault-Bedrock': 'THROTTLED' } : {}),
    tags: { operation: 'chat', fault: injectFailure ? 'bedrock-throttled' : 'none' },
  });
  chatLatency.add(response.timings.duration);
  onlineChatSamples.add(1);
  if (response.status !== 200) {
    unexpectedHttpFailures.add(1);
    return;
  }
  const body = response.json();
  if (!approvedChatResponse(body, data.expectations.exhibits[code], session)) {
    unsupportedFactualOutputs.add(1);
  } else {
    provenanceValidationSamples.add(1);
  }
  if (injectFailure && responseHeader(response, 'X-Companion-Fallback') !== 'deterministic-approved') {
    fallbackFailures.add(1);
  }
}

function loadUuidV7(timestamp, sequence) {
  const time = Math.floor(timestamp).toString(16).padStart(12, '0').slice(-12);
  const seq = Math.floor(sequence).toString(16).padStart(15, '0').slice(-15);
  return `${time.slice(0, 8)}-${time.slice(8, 12)}-7${seq.slice(0, 3)}-8${seq.slice(3, 6)}-${seq.slice(6).padEnd(12, '0')}`;
}

function replay(data) {
  const session = sessionFor(data);
  const expectation = data.expectations.exhibits[EXHIBIT_CODES[0]];
  const sessionIndex = exec.scenario.iterationInTest % data.sessions.length;
  // Stable per-session IDs make later iterations replay the same events and
  // prove idempotency without adding a second request to the 100 RPS envelope.
  const base = Date.parse('2026-01-01T00:00:00.000Z') + sessionIndex * 10_000;
  const events = [2, 0, 1].map((order) => ({
    eventId: loadUuidV7(base + order * 1000, sessionIndex * 3 + order),
    eventType: 'EXHIBIT_OPENED',
    sessionId: session.sessionId,
    exhibitId: expectation.exhibitId,
    occurredAt: new Date(base + order * 1000).toISOString(),
    schemaVersion: '1.0.0',
    contentVersion: CONTENT_VERSION,
    locale: 'en',
    payload: {},
  }));
  const response = http.post(`${BASE_URL}/events/synchronize`, JSON.stringify({
    locator: session.locator,
    events,
  }), { headers: headers(), tags: { operation: 'offline-replay' } });
  if (response.status !== 200) {
    unexpectedHttpFailures.add(1);
    return;
  }
  const body = response.json();
  const expectedOrder = [...events]
    .sort((left, right) => Date.parse(left.occurredAt) - Date.parse(right.occurredAt))
    .map((event) => event.eventId);
  const ordered = Array.isArray(body.synchronizedEventIds) &&
    body.synchronizedEventIds.length === expectedOrder.length &&
    body.synchronizedEventIds.every((eventId, index) => eventId === expectedOrder[index]);
  if (!ordered) replayOrderingFailures.add(1);

  const canonical = body.canonicalState;
  const reconciled = canonical && canonical.sessionId === session.sessionId &&
    canonical.contentVersion === CONTENT_VERSION &&
    canonical.lastSynchronizedEventId === expectedOrder[expectedOrder.length - 1] &&
    Array.isArray(canonical.appliedEventIds) &&
    canonical.appliedEventIds.length === expectedOrder.length &&
    canonical.appliedEventIds.every((eventId, index) => eventId === expectedOrder[index]) &&
    Array.isArray(canonical.visitedExhibitIds) &&
    canonical.visitedExhibitIds.length === 1 &&
    canonical.visitedExhibitIds[0] === expectation.exhibitId &&
    Array.isArray(canonical.answers) && canonical.answers.length === 0 &&
    canonical.acceptedFollowUpCount === 0;
  if (!reconciled) canonicalReconciliationFailures.add(1);
  if (ordered && reconciled) replayReconciliationSamples.add(1);
}

function rejectedWithoutState(response) {
  const body = response.body ? response.json() : {};
  return [401, 403, 410].includes(response.status) && body.chatHistory === undefined &&
    body.profile === undefined && body.trail === undefined && body.canonicalState === undefined;
}

function expiryRead(data) {
  const session = expiredSessionFor(data);
  const response = http.get(`${BASE_URL}/session/state?locator=${encodeURIComponent(session.locator)}`, {
    headers: headers(),
    tags: { operation: 'expiry-read' },
  });
  if (rejectedWithoutState(response)) expiredReadRejectionSamples.add(1);
  else expiredStateLeaks.add(1);
}

function expiryWrite(data) {
  const session = expiredSessionFor(data);
  const occurredAt = Date.now();
  const response = http.post(`${BASE_URL}/events/synchronize`, JSON.stringify({
    locator: session.locator,
    events: [{
      eventId: loadUuidV7(occurredAt, exec.scenario.iterationInTest),
      eventType: 'EXHIBIT_OPENED',
      sessionId: session.sessionId,
      exhibitId: data.expectations.exhibits[EXHIBIT_CODES[0]].exhibitId,
      occurredAt: new Date(occurredAt).toISOString(),
      schemaVersion: '1.0.0',
      contentVersion: CONTENT_VERSION,
      locale: 'en',
      payload: {},
    }],
  }), { headers: headers(), tags: { operation: 'expiry-write' } });
  if (rejectedWithoutState(response)) expiredWriteRejectionSamples.add(1);
  else expiredStateLeaks.add(1);
}

export function mixedPilotTraffic(data) {
  const bucket = exec.scenario.iterationInTest % 100;
  if (bucket < 45) scan(data);
  else if (bucket < 80) chat(data);
  else if (bucket < 94) replay(data);
  else if (bucket < 97) expiryRead(data);
  else expiryWrite(data);
  sleep(0.001);
}

export function scanBurst(data) {
  scan(data, true);
}

export function handleSummary(summary) {
  const artifact = {
    schemaVersion: '1.0.0',
    measuredAt: new Date().toISOString(),
    runId: RUN_ID,
    targetOrigin: BASE_URL,
    contentVersion: CONTENT_VERSION,
    faultInjectionEnabled: ENABLE_FAULT_INJECTION,
    envelope: {
      activeSessions: 1000,
      sustainedRequestsPerSecond: 100,
      sustainedDurationSeconds: 900,
      burstRequestsPerSecond: 300,
      burstDurationSeconds: 60,
    },
    summary,
  };
  return {
    stdout: JSON.stringify({
      requirement: '9.3',
      runId: RUN_ID,
      targetOrigin: BASE_URL,
      contentVersion: CONTENT_VERSION,
      faultInjectionEnabled: ENABLE_FAULT_INJECTION,
      thresholds: summary.metrics,
    }, null, 2),
    'load/results/pilot-summary.json': JSON.stringify(artifact, null, 2),
  };
}
