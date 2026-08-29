import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  AnonymousSessionSchema,
  AnonymousSessionService,
  DynamoDbAnonymousSessionRepository,
  type DynamoDbSessionItem,
  type DynamoDbSessionKey,
  type DynamoDbSessionPersistence,
  SESSION_LIFETIME_MS,
  SessionAlreadyExistsError,
  SessionExpiredError,
  SessionLocatorError,
  createAnonymousSession,
  fromDynamoDbSessionItem,
  signSessionLocator,
  toDynamoDbSessionItem,
  verifySessionLocator,
  type ServerClock,
  type SessionId,
  type SessionIdGenerator,
} from '../src/index.js';

const FIRST_SESSION_ID =
  '018f0f4e-7b32-7cc0-8000-000000000001' as SessionId;
const SECOND_SESSION_ID =
  '018f0f4e-7b32-7cc0-8000-000000000002' as SessionId;
const SIGNING_KEY = Buffer.alloc(32, 7);

class MutableClock implements ServerClock {
  constructor(public value: Date) {}

  now(): Date {
    return new Date(this.value);
  }
}

class SequenceIdGenerator implements SessionIdGenerator {
  constructor(private readonly ids: SessionId[]) {}

  generate(): SessionId {
    const id = this.ids.shift();
    assert.ok(id, 'test session ID sequence was exhausted');
    return id;
  }
}

class MemoryDynamoDbPersistence implements DynamoDbSessionPersistence {
  readonly items = new Map<string, DynamoDbSessionItem>();
  putCount = 0;

  async putIfAbsent(item: DynamoDbSessionItem): Promise<boolean> {
    this.putCount += 1;
    if (this.items.has(item.pk)) {
      return false;
    }
    this.items.set(item.pk, item);
    return true;
  }

  async get(key: DynamoDbSessionKey): Promise<unknown | undefined> {
    const item = this.items.get(key.pk);
    return item?.sk === key.sk ? item : undefined;
  }
}

describe('anonymous session domain', () => {
  it('calculates immutable expiry from server creation time plus exactly 48 hours', () => {
    const createdAt = new Date('2026-03-01T12:34:56.789Z');
    const session = createAnonymousSession(
      new MutableClock(createdAt),
      new SequenceIdGenerator([FIRST_SESSION_ID]),
    );

    assert.equal(session.kind, 'ANONYMOUS');
    assert.equal(session.createdAt, createdAt.toISOString());
    assert.equal(
      Date.parse(session.expiresAt) - Date.parse(session.createdAt),
      SESSION_LIFETIME_MS,
    );
    assert.equal(
      session.ttlEpochSeconds,
      Math.floor(Date.parse(session.expiresAt) / 1_000),
    );
    assert.deepEqual(Object.keys(session).sort(), [
      'createdAt',
      'expiresAt',
      'kind',
      'sessionId',
      'ttlEpochSeconds',
    ]);
    assert.equal(Object.isFrozen(session), true);
  });

  it('rejects persisted sessions whose expiry or cleanup TTL was extended', () => {
    const session = createAnonymousSession(
      new MutableClock(new Date('2026-03-01T00:00:00Z')),
      new SequenceIdGenerator([FIRST_SESSION_ID]),
    );

    assert.equal(
      AnonymousSessionSchema.safeParse({
        ...session,
        expiresAt: '2026-03-03T00:00:01Z',
      }).success,
      false,
    );
    assert.equal(
      AnonymousSessionSchema.safeParse({
        ...session,
        ttlEpochSeconds: session.ttlEpochSeconds + 1,
      }).success,
      false,
    );
  });
});

describe('DynamoDB anonymous session repository', () => {
  it('round-trips the immutable session and uses expiry only as cleanup TTL', async () => {
    const persistence = new MemoryDynamoDbPersistence();
    const repository = new DynamoDbAnonymousSessionRepository(persistence);
    const session = createAnonymousSession(
      new MutableClock(new Date('2026-03-01T00:00:00Z')),
      new SequenceIdGenerator([FIRST_SESSION_ID]),
    );

    const item = toDynamoDbSessionItem(session);
    assert.equal(item.pk, `SESSION#${FIRST_SESSION_ID}`);
    assert.equal(item.ttlEpochSeconds, session.ttlEpochSeconds);
    assert.deepEqual(fromDynamoDbSessionItem(item), session);

    await repository.create(session);
    assert.deepEqual(await repository.getById(FIRST_SESSION_ID), session);
    await assert.rejects(
      repository.create(session),
      SessionAlreadyExistsError,
    );
  });

  it('fails closed when a stored item has a mismatched key or extended expiry', () => {
    const session = createAnonymousSession(
      new MutableClock(new Date('2026-03-01T00:00:00Z')),
      new SequenceIdGenerator([FIRST_SESSION_ID]),
    );
    const item = toDynamoDbSessionItem(session);

    assert.throws(() =>
      fromDynamoDbSessionItem({ ...item, pk: 'SESSION#other' }),
    );
    assert.throws(() =>
      fromDynamoDbSessionItem({
        ...item,
        expiresAt: '2026-03-03T00:00:01Z',
      }),
    );
  });
});

describe('signed session locator', () => {
  it('round-trips a session ID without embedding guest profile data', async () => {
    const locator = await signSessionLocator(FIRST_SESSION_ID, SIGNING_KEY);

    assert.equal(
      await verifySessionLocator(locator, SIGNING_KEY),
      FIRST_SESSION_ID,
    );
    assert.equal(locator.includes('name'), false);
    assert.equal(locator.includes('email'), false);
  });

  it('rejects tampering, the wrong key, malformed locators, and weak keys', async () => {
    const locator = await signSessionLocator(FIRST_SESSION_ID, SIGNING_KEY);
    const [payload, signature] = locator.split('.');
    assert.ok(payload);
    assert.ok(signature);
    const replacement = signature.startsWith('A') ? 'B' : 'A';
    const tampered = `${payload}.${replacement}${signature.slice(1)}`;

    await assert.rejects(
      verifySessionLocator(tampered, SIGNING_KEY),
      SessionLocatorError,
    );
    await assert.rejects(
      verifySessionLocator(locator, Buffer.alloc(32, 8)),
      SessionLocatorError,
    );
    await assert.rejects(
      verifySessionLocator('not-a-locator', SIGNING_KEY),
      SessionLocatorError,
    );
    await assert.rejects(
      signSessionLocator(FIRST_SESSION_ID, 'too-short'),
      RangeError,
    );
  });
});

describe('AnonymousSessionService', () => {
  it('reuses the same active session when the browser presents its locator', async () => {
    const persistence = new MemoryDynamoDbPersistence();
    const clock = new MutableClock(new Date('2026-03-01T00:00:00Z'));
    const service = new AnonymousSessionService(
      new DynamoDbAnonymousSessionRepository(persistence),
      SIGNING_KEY,
      clock,
      new SequenceIdGenerator([FIRST_SESSION_ID]),
    );

    const created = await service.resumeOrCreate();
    clock.value = new Date('2026-03-02T23:59:59.999Z');
    const resumed = await service.resumeOrCreate(created.locator);

    assert.equal(created.resumed, false);
    assert.equal(resumed.resumed, true);
    assert.equal(resumed.session.sessionId, created.session.sessionId);
    assert.equal(resumed.locator, created.locator);
    assert.equal(persistence.putCount, 1);
  });

  it('creates a new anonymous session when browser storage is absent or invalid', async () => {
    const persistence = new MemoryDynamoDbPersistence();
    const service = new AnonymousSessionService(
      new DynamoDbAnonymousSessionRepository(persistence),
      SIGNING_KEY,
      new MutableClock(new Date('2026-03-01T00:00:00Z')),
      new SequenceIdGenerator([FIRST_SESSION_ID, SECOND_SESSION_ID]),
    );

    const first = await service.resumeOrCreate();
    const afterClearedStorage = await service.resumeOrCreate('invalid');

    assert.equal(first.session.sessionId, FIRST_SESSION_ID);
    assert.equal(afterClearedStorage.session.sessionId, SECOND_SESSION_ID);
    assert.equal(afterClearedStorage.resumed, false);
    assert.equal(persistence.putCount, 2);
  });

  it('denies state at exact server expiry even while the DynamoDB item remains', async () => {
    const persistence = new MemoryDynamoDbPersistence();
    const clock = new MutableClock(new Date('2026-03-01T00:00:00Z'));
    const service = new AnonymousSessionService(
      new DynamoDbAnonymousSessionRepository(persistence),
      SIGNING_KEY,
      clock,
      new SequenceIdGenerator([FIRST_SESSION_ID]),
    );
    const created = await service.resumeOrCreate();

    clock.value = new Date(created.session.expiresAt);

    await assert.rejects(
      service.requireActive(created.locator),
      SessionExpiredError,
    );
    assert.equal(persistence.items.size, 1);
  });
});
