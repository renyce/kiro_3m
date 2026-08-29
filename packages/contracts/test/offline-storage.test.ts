import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { indexedDB } from 'fake-indexeddb';

import {
  CompanionChatOfflineStorage,
  createCurrentAnswerKey,
  createOutboxEvent,
  createUuidV7,
  OutboxEventCollisionError,
  UuidV7Schema,
  type CurrentAnswerInput,
  type OfflineEventType,
  type OutboxEventDraft,
} from '../src/index.js';

let databaseCounter = 0;

const metadata = {
  schemaVersion: '1.0.0',
  contentVersion: 'pilot-2026-01',
  locale: 'en' as const,
};

function deterministicCrypto(byte: number): Pick<Crypto, 'getRandomValues'> {
  return {
    getRandomValues<T extends ArrayBufferView | null>(array: T): T {
      if (array instanceof Uint8Array) {
        array.fill(byte);
      }
      return array;
    },
  };
}

function event(
  eventType: OfflineEventType,
  occurredAt: string,
  randomByte: number,
  overrides: Partial<OutboxEventDraft> = {},
): OutboxEventDraft {
  return {
    ...createOutboxEvent(
      {
        eventType,
        sessionId: 'session-01',
        exhibitId: 'exhibit-river-01',
        occurredAt,
        payload: { source: 'offline' },
        ...metadata,
      },
      { now: Date.parse(occurredAt), crypto: deterministicCrypto(randomByte) },
    ),
    ...overrides,
  };
}

function answer(occurredAt: string, optionId: string): CurrentAnswerInput {
  return {
    sessionId: 'session-01',
    exhibitId: 'exhibit-river-01',
    questionId: 'question-river-01',
    optionId,
    traitMappingVersion: 'traits-1',
    occurredAt,
    ...metadata,
  };
}

function storage(now = '2026-01-15T10:00:10.000Z'): CompanionChatOfflineStorage {
  databaseCounter += 1;
  return new CompanionChatOfflineStorage({
    indexedDB,
    databaseName: `companion-chat-offline-test-${databaseCounter}`,
    now: () => new Date(now),
  });
}

describe('UUIDv7 event records', () => {
  it('creates a valid UUIDv7 carrying the supplied millisecond timestamp', () => {
    const timestamp = 1_736_937_600_123;
    const eventId = createUuidV7({ now: timestamp, crypto: deterministicCrypto(0xab) });

    assert.equal(UuidV7Schema.safeParse(eventId).success, true);
    assert.equal(eventId[14], '7');
    assert.match(eventId[19]!, /[89ab]/);
    assert.equal(Number.parseInt(eventId.replaceAll('-', '').slice(0, 12), 16), timestamp);
  });

  it('rejects timestamps outside the UUIDv7 48-bit timestamp field', () => {
    assert.throws(
      () => createUuidV7({ now: 0x1000000000000, crypto: deterministicCrypto(0) }),
      RangeError,
    );
  });
});

describe('CompanionChatOfflineStorage', () => {
  it('uses a session and exhibit compound key for the current answer', () => {
    assert.deepEqual(createCurrentAnswerKey('session-01', 'exhibit-river-01'), [
      'session-01',
      'exhibit-river-01',
    ]);
  });

  it('atomically replaces the current answer while retaining ordered change events', async () => {
    const repository = storage();
    const firstOccurredAt = '2026-01-15T10:00:00.000Z';
    const secondOccurredAt = '2026-01-15T10:00:05.000Z';

    const first = await repository.saveCurrentAnswer(
      answer(firstOccurredAt, 'option-near-water'),
      event('BEHAVIOR_ANSWER_SET', firstOccurredAt, 1),
    );
    const second = await repository.saveCurrentAnswer(
      answer(secondOccurredAt, 'option-shady-trail'),
      event('BEHAVIOR_ANSWER_SET', secondOccurredAt, 2),
    );

    const current = await repository.getCurrentAnswer('session-01', 'exhibit-river-01');
    const queued = await repository.listQueuedEvents('session-01');

    assert.equal(first.answer.localSequence, 1);
    assert.equal(second.answer.localSequence, 2);
    assert.equal(current?.optionId, 'option-shady-trail');
    assert.equal(current?.eventId, second.event.eventId);
    assert.deepEqual(
      queued.map((queuedEvent) => queuedEvent.localSequence),
      [1, 2],
    );
    assert.ok(
      queued.every(
        (queuedEvent) =>
          queuedEvent.schemaVersion === metadata.schemaVersion &&
          queuedEvent.contentVersion === metadata.contentVersion,
      ),
    );

    await repository.close();
  });

  it('queues a repeated event ID only once and preserves its original sequence', async () => {
    const repository = storage();
    const draft = event('EXHIBIT_OPENED', '2026-01-15T10:00:00.000Z', 3);

    const first = await repository.enqueueEvent(draft);
    const retry = await repository.enqueueEvent(draft);
    const queued = await repository.listQueuedEvents('session-01');

    assert.deepEqual(retry, first);
    assert.equal(first.localSequence, 1);
    assert.equal(queued.length, 1);

    await repository.close();
  });

  it('rejects reuse of an event ID for different event content', async () => {
    const repository = storage();
    const original = event('EXHIBIT_OPENED', '2026-01-15T10:00:00.000Z', 4);
    await repository.enqueueEvent(original);

    await assert.rejects(
      repository.enqueueEvent({
        ...original,
        eventType: 'FOLLOW_UP_ACCEPTED',
      }),
      OutboxEventCollisionError,
    );
    assert.equal((await repository.listQueuedEvents('session-01')).length, 1);

    await repository.close();
  });

  it('does not save an answer when its event has incompatible scope metadata', async () => {
    const repository = storage();
    const occurredAt = '2026-01-15T10:00:00.000Z';
    const mismatched = event('BEHAVIOR_ANSWER_SET', occurredAt, 5, {
      contentVersion: 'pilot-2026-02',
    });

    await assert.rejects(
      repository.saveCurrentAnswer(answer(occurredAt, 'option-near-water'), mismatched),
      /same versioned answer change/,
    );
    assert.equal(
      await repository.getCurrentAnswer('session-01', 'exhibit-river-01'),
      undefined,
    );
    assert.deepEqual(await repository.listQueuedEvents('session-01'), []);

    await repository.close();
  });

  it('removes only acknowledged events owned by the specified session', async () => {
    const repository = storage();
    const first = await repository.enqueueEvent(
      event('EXHIBIT_OPENED', '2026-01-15T10:00:00.000Z', 6),
    );
    const otherSession = event('EXHIBIT_OPENED', '2026-01-15T10:00:01.000Z', 7, {
      sessionId: 'session-02',
    });
    const second = await repository.enqueueEvent(otherSession);

    await repository.removeQueuedEvents('session-01', [first.eventId, second.eventId]);

    assert.deepEqual(await repository.listQueuedEvents('session-01'), []);
    assert.equal((await repository.listQueuedEvents('session-02')).length, 1);

    await repository.close();
  });
});
