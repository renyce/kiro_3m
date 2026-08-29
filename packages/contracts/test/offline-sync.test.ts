import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CompanionOfflineSyncEngine,
  lookupCachedApprovedContent,
  syntheticRiverGliderExhibit,
  type CanonicalCompanionState,
  type CompanionChatEvent,
  type QueuedOutboxEvent,
} from '../src/index.js';

const SESSION_ID = '018f0c10-7b2d-7abc-8def-1234567890ab';
const expectation = {
  supportedSchemaVersion: syntheticRiverGliderExhibit.schemaVersion,
  contentVersion: syntheticRiverGliderExhibit.contentVersion,
  locale: 'en' as const,
  exhibitId: syntheticRiverGliderExhibit.exhibitId,
};

function queued(eventId: string, occurredAt: string, localSequence: number): QueuedOutboxEvent {
  return {
    eventId,
    eventType: 'EXHIBIT_OPENED',
    sessionId: SESSION_ID,
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    occurredAt,
    payload: {},
    schemaVersion: syntheticRiverGliderExhibit.schemaVersion,
    contentVersion: syntheticRiverGliderExhibit.contentVersion,
    locale: 'en',
    localSequence,
    enqueuedAt: '2026-01-16T00:00:00Z',
  };
}

describe('Wave 4 offline curated lookup', () => {
  it('uses deterministic approved retrieval and never lowers the direct threshold', () => {
    const direct = lookupCachedApprovedContent({
      question: 'Where is the shallow water reed habitat around dusk?',
      bundle: syntheticRiverGliderExhibit,
      expectation,
      thresholds: { direct: 0.78, closest: 0.55 },
      onlineDirectThreshold: 0.78,
      preference: { mode: 'ENTHUSIAST', selectedByGuest: true },
    });
    assert.equal(direct.mode, 'DIRECT');
    if (direct.mode !== 'UNAVAILABLE') {
      assert.equal(direct.variant, 'enthusiast');
      assert.equal(direct.factId, syntheticRiverGliderExhibit.leadFactId);
    }

    const unavailable = lookupCachedApprovedContent({
      question: 'quantum telescope volcano',
      bundle: syntheticRiverGliderExhibit,
      expectation,
      thresholds: { direct: 0.78, closest: 0.55 },
      onlineDirectThreshold: 0.78,
    });
    assert.equal(unavailable.mode, 'UNAVAILABLE');
    assert.throws(() => lookupCachedApprovedContent({
      question: 'habitat',
      bundle: syntheticRiverGliderExhibit,
      expectation,
      thresholds: { direct: 0.7, closest: 0.55 },
      onlineDirectThreshold: 0.78,
    }), /must not be lower/);
  });
});

describe('Wave 4 ordered idempotent synchronization', () => {
  it('replays by occurrence time, removes acknowledgements, and returns canonical server state', async () => {
    const events = [
      queued('018f0c10-7b2d-7002-8000-000000000002', '2026-01-15T22:00:00Z', 1),
      queued('018f0c10-7b2d-7001-8000-000000000001', '2026-01-15T21:00:00Z', 2),
    ];
    const received: string[] = [];
    const removed: string[] = [];
    const state: CanonicalCompanionState = {
      sessionId: SESSION_ID,
      visitedExhibitIds: [syntheticRiverGliderExhibit.exhibitId],
      answers: [],
      acceptedFollowUpCount: 0,
    };
    const engine = new CompanionOfflineSyncEngine(
      {
        listQueuedEvents: async () => events,
        removeQueuedEvents: async (_sessionId, ids) => { removed.push(...ids); },
      },
      {
        ingest: async (_locator: string, event: CompanionChatEvent) => {
          received.push(event.eventId);
          return { status: 'APPLIED', answerProjectionChanged: false, state };
        },
      },
      () => new Date('2026-01-16T00:00:00Z'),
    );
    const result = await engine.synchronize({
      locator: 'signed-locator',
      sessionId: SESSION_ID,
      expiresAt: '2026-01-17T00:00:00Z',
      expectation: {
        supportedSchemaVersion: expectation.supportedSchemaVersion,
        contentVersion: expectation.contentVersion,
        locale: expectation.locale,
      },
    });
    assert.deepEqual(received, [events[1]!.eventId, events[0]!.eventId]);
    assert.deepEqual(removed, received);
    assert.deepEqual(result.synchronizedEventIds, received);
    assert.equal(result.canonicalState, state);
  });

  it('rejects all replay after server expiry', async () => {
    let called = false;
    const engine = new CompanionOfflineSyncEngine(
      {
        listQueuedEvents: async () => [],
        removeQueuedEvents: async () => undefined,
      },
      {
        ingest: async () => {
          called = true;
          throw new Error('must not run');
        },
      },
      () => new Date('2026-01-17T00:00:00Z'),
    );
    await assert.rejects(engine.synchronize({
      locator: 'signed-locator',
      sessionId: SESSION_ID,
      expiresAt: '2026-01-17T00:00:00Z',
      expectation: {
        supportedSchemaVersion: expectation.supportedSchemaVersion,
        contentVersion: expectation.contentVersion,
        locale: expectation.locale,
      },
    }), /Expired sessions/);
    assert.equal(called, false);
  });
});
