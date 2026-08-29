import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { indexedDB } from 'fake-indexeddb';

import {
  AnonymousSessionService,
  COMPANION_CHAT_LIFECYCLE_CONFIGURATION,
  COMPANION_CHAT_SESSION_STATE_ENTITIES,
  CompanionChatExpiryController,
  CompanionChatOfflineStorage,
  CompanionOfflineSyncEngine,
  OfflineSynchronizationError,
  ProfileConsentService,
  SESSION_LIFETIME_MS,
  SessionExpiredError,
  SessionExpiryMiddleware,
  assertCompanionChatLifecycleConfiguration,
  auditCompanionChatLifecycleConfiguration,
  clearExpiredCompanionChatClientState,
  createOutboxEvent,
  syntheticRiverGliderExhibit,
  verifyCompanionChatLifecycleDeployment,
  type AnonymousSession,
  type AnonymousSessionRepository,
  type CurrentAnswerInput,
  type ProfileConsentRecord,
  type ProfileConsentRepository,
  type QueuedOutboxEvent,
  type ServerClock,
  type SessionId,
} from '../src/index.js';

const CREATED_AT = new Date('2026-01-15T12:00:00.000Z');
const EXPIRES_AT = new Date(CREATED_AT.getTime() + SESSION_LIFETIME_MS);
const SESSION_ID = '018f0f4e-7b32-7cc0-8000-000000000503' as SessionId;
const OTHER_SESSION_ID = '018f0f4e-7b32-7cc0-8000-000000000504' as SessionId;
const SIGNING_KEY = 'wave-5-expiry-signing-key-is-at-least-32-bytes';

class MutableClock implements ServerClock {
  constructor(public value: Date) {}
  now(): Date {
    return new Date(this.value);
  }
}

class MemorySessions implements AnonymousSessionRepository {
  readonly values = new Map<SessionId, AnonymousSession>();
  async create(session: AnonymousSession): Promise<void> {
    this.values.set(session.sessionId, session);
  }
  async getById(sessionId: SessionId): Promise<AnonymousSession | undefined> {
    return this.values.get(sessionId);
  }
}

async function sessionHarness() {
  const clock = new MutableClock(new Date(CREATED_AT));
  const repository = new MemorySessions();
  const sessions = new AnonymousSessionService(
    repository,
    SIGNING_KEY,
    clock,
    { generate: () => SESSION_ID },
  );
  const access = await sessions.resumeOrCreate();
  return {
    clock,
    repository,
    access,
    expiry: new SessionExpiryMiddleware(sessions),
  };
}

function deterministicCrypto(byte: number): Pick<Crypto, 'getRandomValues'> {
  return {
    getRandomValues<T extends ArrayBufferView | null>(array: T): T {
      if (array instanceof Uint8Array) array.fill(byte);
      return array;
    },
  };
}

function draft(sessionId: string, eventIdByte: number, occurredAt: string) {
  return createOutboxEvent({
    eventType: 'EXHIBIT_OPENED',
    sessionId,
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    occurredAt,
    schemaVersion: syntheticRiverGliderExhibit.schemaVersion,
    contentVersion: syntheticRiverGliderExhibit.contentVersion,
    locale: 'en',
  }, {
    now: Date.parse(occurredAt),
    crypto: deterministicCrypto(eventIdByte),
  });
}

describe('Wave 5 exact server cutoff', () => {
  it('allows reads and writes at expiry minus 1 ms and rejects both at equality and after', async () => {
    const harness = await sessionHarness();
    let reads = 0;
    let writes = 0;

    harness.clock.value = new Date(EXPIRES_AT.getTime() - 1);
    assert.equal(await harness.expiry.withAuthorizedRead(
      harness.access.locator,
      () => { reads += 1; return 'state'; },
    ), 'state');
    assert.equal(await harness.expiry.withAuthorizedMutation(
      harness.access.locator,
      () => { writes += 1; return 'written'; },
    ), 'written');

    for (const timestamp of [EXPIRES_AT.getTime(), EXPIRES_AT.getTime() + 1]) {
      harness.clock.value = new Date(timestamp);
      await assert.rejects(
        harness.expiry.withAuthorizedRead(
          harness.access.locator,
          () => { reads += 1; return 'must not read'; },
        ),
        SessionExpiredError,
      );
      await assert.rejects(
        harness.expiry.withAuthorizedMutation(
          harness.access.locator,
          () => { writes += 1; return 'must not write'; },
        ),
        SessionExpiredError,
      );
    }

    assert.equal(reads, 1);
    assert.equal(writes, 1);
    assert.equal(harness.repository.values.size, 1, 'pending physical cleanup cannot authorize access');
  });

  it('does not return state when expiry is crossed during an asynchronous read', async () => {
    const harness = await sessionHarness();
    harness.clock.value = new Date(EXPIRES_AT.getTime() - 1);
    await assert.rejects(
      harness.expiry.withAuthorizedRead(harness.access.locator, () => {
        harness.clock.value = new Date(EXPIRES_AT);
        return { profile: 'must not escape' };
      }),
      SessionExpiredError,
    );
  });

  it('requires the consent repository to enforce expiry in the atomic write', async () => {
    const harness = await sessionHarness();
    const records = new Map<SessionId, ProfileConsentRecord>();
    let expireDuringPut = false;
    const repository: ProfileConsentRepository = {
      get: async (sessionId) => records.get(sessionId),
      putIfSessionActive: async ({ record, expiresAt }) => {
        if (expireDuringPut) harness.clock.value = new Date(expiresAt);
        if (harness.clock.now().getTime() >= Date.parse(expiresAt)) return false;
        records.set(record.sessionId, record);
        return true;
      },
    };
    const consent = new ProfileConsentService(repository, 'wave-5-v1', harness.expiry, harness.clock);

    harness.clock.value = new Date(EXPIRES_AT.getTime() - 1);
    expireDuringPut = true;
    await assert.rejects(
      consent.decide(harness.access.locator, 'GRANTED'),
      SessionExpiredError,
    );
    assert.equal(records.size, 0);
  });
});

describe('Wave 5 offline replay cutoff and cleanup', () => {
  it('stops a multi-event replay at expiry and retains every unacknowledged event', async () => {
    const occurredAt = '2026-01-16T12:00:00.000Z';
    const events: QueuedOutboxEvent[] = [
      { ...draft(SESSION_ID, 1, occurredAt), localSequence: 1, enqueuedAt: occurredAt },
      { ...draft(SESSION_ID, 2, '2026-01-16T12:00:01.000Z'), localSequence: 2, enqueuedAt: occurredAt },
    ];
    const remaining = new Map(events.map((event) => [event.eventId, event]));
    const sent: string[] = [];
    let now = new Date(EXPIRES_AT.getTime() - 1);
    const engine = new CompanionOfflineSyncEngine(
      {
        listQueuedEvents: async () => [...remaining.values()],
        removeQueuedEvents: async (_sessionId, ids) => {
          for (const id of ids) remaining.delete(id);
        },
      },
      {
        ingest: async (_locator, event) => {
          sent.push(event.eventId);
          now = new Date(EXPIRES_AT);
          return {
            status: 'APPLIED',
            answerProjectionChanged: false,
            state: {
              sessionId: SESSION_ID,
              visitedExhibitIds: [event.exhibitId],
              answers: [],
              acceptedFollowUpCount: 0,
            },
          };
        },
      },
      () => new Date(now),
    );

    await assert.rejects(engine.synchronize({
      locator: 'signed-locator',
      sessionId: SESSION_ID,
      expiresAt: EXPIRES_AT.toISOString(),
      expectation: {
        supportedSchemaVersion: syntheticRiverGliderExhibit.schemaVersion,
        contentVersion: syntheticRiverGliderExhibit.contentVersion,
        locale: 'en',
      },
    }), (error: unknown) =>
      error instanceof OfflineSynchronizationError && error.issue === 'SESSION_EXPIRED');

    assert.deepEqual(sent, [events[0]!.eventId]);
    assert.deepEqual([...remaining.keys()], events.map((event) => event.eventId));
  });

  it('atomically clears only the expired session answer, outbox, and sequence state', async () => {
    const storage = new CompanionChatOfflineStorage({
      indexedDB,
      databaseName: `wave-5-expiry-${Date.now()}-${Math.random()}`,
      now: () => new Date(CREATED_AT),
    });
    const occurredAt = '2026-01-16T12:00:00.000Z';
    const answer: CurrentAnswerInput = {
      sessionId: SESSION_ID,
      exhibitId: syntheticRiverGliderExhibit.exhibitId,
      questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
      optionId: syntheticRiverGliderExhibit.behavioralQuestion.options[0]!.optionId,
      traitMappingVersion: syntheticRiverGliderExhibit.behavioralQuestion.traitMappingVersion,
      occurredAt,
      schemaVersion: syntheticRiverGliderExhibit.schemaVersion,
      contentVersion: syntheticRiverGliderExhibit.contentVersion,
      locale: 'en',
    };
    const answerEvent = {
      ...draft(SESSION_ID, 3, occurredAt),
      eventType: 'BEHAVIOR_ANSWER_SET' as const,
      payload: {
        questionId: answer.questionId,
        optionId: answer.optionId,
        traitMappingVersion: answer.traitMappingVersion,
      },
    };
    await storage.saveCurrentAnswer(answer, answerEvent);
    await storage.enqueueEvent(draft(OTHER_SESSION_ID, 4, occurredAt));

    let cacheClearedFor: string | undefined;
    assert.equal(await clearExpiredCompanionChatClientState({
      sessionId: SESSION_ID,
      expiresAt: EXPIRES_AT.toISOString(),
      now: new Date(EXPIRES_AT),
      offlineStorage: storage,
      sessionCacheStorage: {
        clearSession: async (sessionId) => { cacheClearedFor = sessionId; },
      },
      sessionMetadataStorage: {
        clearSession: async (sessionId) => { assert.equal(sessionId, SESSION_ID); },
      },
    }), true);

    assert.equal(
      await storage.getCurrentAnswer(SESSION_ID, syntheticRiverGliderExhibit.exhibitId),
      undefined,
    );
    assert.deepEqual(await storage.listQueuedEvents(SESSION_ID), []);
    assert.equal((await storage.listQueuedEvents(OTHER_SESSION_ID)).length, 1);
    assert.equal(cacheClearedFor, SESSION_ID);
    await storage.close();
  });

  it('does not clear an active session before the cutoff', async () => {
    let cleared = false;
    assert.equal(await clearExpiredCompanionChatClientState({
      sessionId: SESSION_ID,
      expiresAt: EXPIRES_AT.toISOString(),
      now: new Date(EXPIRES_AT.getTime() - 1),
      offlineStorage: { clearSession: async () => { cleared = true; } },
      sessionCacheStorage: { clearSession: async () => { cleared = true; } },
      sessionMetadataStorage: { clearSession: async () => { cleared = true; } },
    }), false);
    assert.equal(cleared, false);
  });

  it('publishes expiry immediately at equality and clears every session-owned store', async () => {
    let now = new Date(EXPIRES_AT.getTime() - 1);
    let scheduled: (() => void) | undefined;
    const cleared: string[] = [];
    const controller = new CompanionChatExpiryController({
      sessionId: SESSION_ID,
      expiresAt: EXPIRES_AT.toISOString(),
      now: () => new Date(now),
      scheduler: {
        schedule: (callback) => { scheduled = callback; return 'timer'; },
        cancel: () => undefined,
      },
      offlineStorage: { clearSession: async () => { cleared.push('offline'); } },
      sessionCacheStorage: { clearSession: async () => { cleared.push('cache'); } },
      sessionMetadataStorage: { clearSession: async () => { cleared.push('metadata'); } },
    });
    let notifications = 0;
    controller.subscribe(() => { notifications += 1; });
    controller.start();
    assert.equal(controller.getSnapshot(), 'ACTIVE');
    assert.ok(scheduled);

    now = new Date(EXPIRES_AT);
    scheduled();
    assert.equal(controller.getSnapshot(), 'EXPIRED');
    assert.equal(notifications, 1);
    await controller.waitForCleanup();
    assert.deepEqual(cleared.sort(), ['cache', 'metadata', 'offline']);
  });
});

describe('Wave 5 physical cleanup configuration', () => {
  it('requires inspected deployed controls to share immutable expiry and deny TTL-based authorization', async () => {
    const deployed = await verifyCompanionChatLifecycleDeployment({
      inspectDeployedControls: async () => COMPANION_CHAT_LIFECYCLE_CONFIGURATION,
    });
    assertCompanionChatLifecycleConfiguration(deployed);
    assert.deepEqual(
      deployed.stateEntitiesUsingImmutableSessionExpiry,
      COMPANION_CHAT_SESSION_STATE_ENTITIES,
    );
    assert.equal(deployed.physicalDeletionGrantsAccess, false);
  });

  it('reports delayed-cleanup configurations that could extend or leak access', () => {
    const audit = auditCompanionChatLifecycleConfiguration({
      ...COMPANION_CHAT_LIFECYCLE_CONFIGURATION,
      dynamoDbTtlEnabled: false,
      dynamoDbTtlAttribute: 'wrongAttribute',
      stateEntitiesUsingImmutableSessionExpiry: ['SESSION'],
      providerTokensDeletedAtOrBeforeExpiry: false,
      physicalDeletionGrantsAccess: true,
      clientStoresClearedOnObservedExpiry: [],
    });
    assert.equal(audit.compliant, false);
    assert.ok(audit.violations.includes('DYNAMODB_TTL_DISABLED'));
    assert.ok(audit.violations.includes('PHYSICAL_DELETION_USED_FOR_AUTHORIZATION'));
    assert.ok(audit.violations.includes('MISSING_SESSION_EXPIRY_ENTITY:EVENT'));
    assert.ok(audit.violations.includes('MISSING_CLIENT_EXPIRY_CLEANUP:eventOutbox'));
  });
});
