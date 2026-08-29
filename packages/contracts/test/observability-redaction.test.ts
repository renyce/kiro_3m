import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createOperationalContext,
  createOperationalSurrogate,
  serializePrivacySafeRecord,
  UnsafeTelemetryFieldError,
} from '../src/index.js';

const SURROGATE_KEY = '0123456789abcdef0123456789abcdef';

describe('serializePrivacySafeRecord', () => {
  it('retains only explicitly allowlisted scalar fields', () => {
    const serialized = serializePrivacySafeRecord(
      {
        operation: 'chat.answer',
        outcome: 'DIRECT',
        durationMs: 42,
        cacheHit: true,
        questionBody: 'Where does this animal sleep?',
        instagramAccessToken: 'secret-token',
        emailAddress: 'guest@example.test',
        requestId: 'request-direct-identifier',
      },
      ['operation', 'outcome', 'durationMs', 'cacheHit'],
    );

    assert.deepEqual({ ...serialized }, {
      operation: 'chat.answer',
      outcome: 'DIRECT',
      durationMs: 42,
      cacheHit: true,
    });
    assert.equal(Object.isFrozen(serialized), true);
    assert.equal('questionBody' in serialized, false);
    assert.equal('instagramAccessToken' in serialized, false);
    assert.equal('emailAddress' in serialized, false);
    assert.equal('requestId' in serialized, false);
  });

  it('fails closed when an allowlist accidentally names sensitive data', () => {
    const sensitiveFields = [
      'rawQuestionText',
      'oauthAccessToken',
      'providerSubject',
      'answerLabel',
      'requestId',
      'sessionId',
      'accountId',
      'deviceId',
      'ipAddress',
    ];

    for (const field of sensitiveFields) {
      assert.throws(
        () => serializePrivacySafeRecord({}, [field]),
        (error: unknown) =>
          error instanceof UnsafeTelemetryFieldError && error.field === field,
      );
    }
  });

  it('rejects nested, null, undefined, and non-finite allowlisted values', () => {
    for (const value of [{ nested: true }, null, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(
        () => serializePrivacySafeRecord({ outcome: value }, ['outcome']),
        UnsafeTelemetryFieldError,
      );
    }

    assert.deepEqual(
      { ...serializePrivacySafeRecord({ outcome: undefined }, ['outcome']) },
      {},
    );
  });
});

describe('operational surrogates', () => {
  it('creates stable, non-reversible, identifier-specific surrogates', () => {
    const first = createOperationalSurrogate('session-123', SURROGATE_KEY);
    const repeated = createOperationalSurrogate('session-123', SURROGATE_KEY);
    const second = createOperationalSurrogate('session-456', SURROGATE_KEY);

    assert.equal(first, repeated);
    assert.notEqual(first, second);
    assert.equal(first.length, 22);
    assert.equal(first.includes('session-123'), false);
  });

  it('rejects weak keys and empty identifiers', () => {
    assert.throws(
      () => createOperationalSurrogate('session-123', 'too-short'),
      /at least 32 bytes/,
    );
    assert.throws(
      () => createOperationalSurrogate('   ', SURROGATE_KEY),
      /must not be empty/,
    );
  });

  it('returns only request and session surrogates in operational context', () => {
    const context = createOperationalContext(
      { requestId: 'request-123', sessionId: 'session-123' },
      SURROGATE_KEY,
    );

    assert.deepEqual(Object.keys(context).sort(), [
      'requestSurrogate',
      'sessionSurrogate',
    ]);
    assert.equal('requestId' in context, false);
    assert.equal('sessionId' in context, false);
    assert.equal(Object.isFrozen(context), true);
    assert.notEqual(context.requestSurrogate, context.sessionSurrogate);
  });
});
