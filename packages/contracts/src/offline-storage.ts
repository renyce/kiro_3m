import { z } from 'zod';

import {
  ContentVersionSchema,
  ImmutableContentRecordIdSchema,
  SchemaVersionSchema,
} from './content-versioning.js';

export const COMPANION_CHAT_OFFLINE_DATABASE_NAME = 'companion-chat-offline';
export const COMPANION_CHAT_OFFLINE_DATABASE_VERSION = 1;

export const OFFLINE_STORE_NAMES = {
  answers: 'currentAnswers',
  outbox: 'eventOutbox',
  metadata: 'metadata',
} as const;

const OUTBOX_SESSION_SEQUENCE_INDEX = 'bySessionAndSequence';
const SESSION_IDENTIFIER_MAX_LENGTH = 512;
const MAX_UUID_V7_TIMESTAMP = 0xffffffffffff;

const SessionIdentifierSchema = z.string().trim().min(1).max(SESSION_IDENTIFIER_MAX_LENGTH);
const IsoDateTimeSchema = z.iso.datetime({ offset: true });
const LocaleSchema = z.literal('en');
const EventPayloadValueSchema = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

/** UUIDv7 is both an idempotency key and a time-sortable event identifier. */
export const UuidV7Schema = z
  .uuid()
  .refine(
    (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value),
    'Event ID must be a UUIDv7',
  );
export type UuidV7 = z.infer<typeof UuidV7Schema>;

export const OfflineEventTypeSchema = z.enum([
  'EXHIBIT_OPENED',
  'BEHAVIOR_ANSWER_SET',
  'FOLLOW_UP_ACCEPTED',
]);
export type OfflineEventType = z.infer<typeof OfflineEventTypeSchema>;

const VersionedOfflineRecordFields = {
  schemaVersion: SchemaVersionSchema,
  contentVersion: ContentVersionSchema,
  locale: LocaleSchema,
} as const;

/**
 * Compound IndexedDB key. Including the session prevents a restored or newly
 * created session from inheriting another session's answer in the same browser.
 */
export type CurrentAnswerKey = [sessionId: string, exhibitId: string];

export function createCurrentAnswerKey(
  sessionId: string,
  exhibitId: string,
): CurrentAnswerKey {
  return [
    SessionIdentifierSchema.parse(sessionId),
    ImmutableContentRecordIdSchema.parse(exhibitId),
  ];
}

export const CurrentAnswerInputSchema = z
  .object({
    sessionId: SessionIdentifierSchema,
    exhibitId: ImmutableContentRecordIdSchema,
    questionId: ImmutableContentRecordIdSchema,
    optionId: ImmutableContentRecordIdSchema,
    traitMappingVersion: ContentVersionSchema,
    occurredAt: IsoDateTimeSchema,
    ...VersionedOfflineRecordFields,
  })
  .strict();
export type CurrentAnswerInput = z.infer<typeof CurrentAnswerInputSchema>;

export const CurrentAnswerRecordSchema = CurrentAnswerInputSchema.extend({
  eventId: UuidV7Schema,
  localSequence: z.number().int().positive(),
}).strict();
export type CurrentAnswerRecord = z.infer<typeof CurrentAnswerRecordSchema>;

export const OutboxEventDraftSchema = z
  .object({
    eventId: UuidV7Schema,
    eventType: OfflineEventTypeSchema,
    sessionId: SessionIdentifierSchema,
    exhibitId: ImmutableContentRecordIdSchema,
    occurredAt: IsoDateTimeSchema,
    payload: z.record(z.string(), EventPayloadValueSchema),
    ...VersionedOfflineRecordFields,
  })
  .strict();
export type OutboxEventDraft = z.infer<typeof OutboxEventDraftSchema>;

export const QueuedOutboxEventSchema = OutboxEventDraftSchema.extend({
  localSequence: z.number().int().positive(),
  enqueuedAt: IsoDateTimeSchema,
}).strict();
export type QueuedOutboxEvent = z.infer<typeof QueuedOutboxEventSchema>;

interface SequenceMetadataRecord {
  readonly key: string;
  readonly lastSequence: number;
}

export interface CreateOutboxEventInput {
  readonly eventType: OfflineEventType;
  readonly sessionId: string;
  readonly exhibitId: string;
  readonly occurredAt: string;
  readonly payload?: Readonly<Record<string, string | number | boolean | null>>;
  readonly schemaVersion: string;
  readonly contentVersion: string;
  readonly locale: 'en';
}

export interface UuidV7Options {
  readonly now?: number;
  readonly crypto?: Pick<Crypto, 'getRandomValues'>;
}

/** Creates a standards-shaped UUIDv7 without relying on a network or package API. */
export function createUuidV7(options: UuidV7Options = {}): UuidV7 {
  const timestamp = options.now ?? Date.now();
  if (!Number.isInteger(timestamp) || timestamp < 0 || timestamp > MAX_UUID_V7_TIMESTAMP) {
    throw new RangeError('UUIDv7 timestamp must be an integer between 0 and 2^48 - 1');
  }

  const cryptoProvider = options.crypto ?? globalThis.crypto;
  if (cryptoProvider === undefined) {
    throw new Error('A cryptographically secure random source is required for UUIDv7');
  }

  const random = cryptoProvider.getRandomValues(new Uint8Array(10));
  const bytes = new Uint8Array(16);
  let remainingTimestamp = timestamp;
  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = remainingTimestamp % 256;
    remainingTimestamp = Math.floor(remainingTimestamp / 256);
  }

  bytes[6] = 0x70 | (random[0]! & 0x0f);
  bytes[7] = random[1]!;
  bytes[8] = 0x80 | (random[2]! & 0x3f);
  bytes.set(random.subarray(3), 9);

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return UuidV7Schema.parse(
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
  );
}

export function createOutboxEvent(
  input: CreateOutboxEventInput,
  options: UuidV7Options = {},
): OutboxEventDraft {
  return OutboxEventDraftSchema.parse({
    ...input,
    eventId: createUuidV7(options),
    payload: input.payload ?? {},
  });
}

export class OutboxEventCollisionError extends Error {
  readonly eventId: string;

  constructor(eventId: string) {
    super(`Outbox event ${eventId} already exists with different content`);
    this.name = 'OutboxEventCollisionError';
    this.eventId = eventId;
  }
}

export interface CompanionChatOfflineStorageOptions {
  readonly indexedDB?: IDBFactory;
  readonly databaseName?: string;
  readonly now?: () => Date;
}

export interface SavedAnswerAndEvent {
  readonly answer: CurrentAnswerRecord;
  readonly event: QueuedOutboxEvent;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result), { once: true });
    request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB request failed')), {
      once: true,
    });
  });
}

function transactionFinished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve(), { once: true });
    transaction.addEventListener(
      'abort',
      () => reject(transaction.error ?? new Error('IndexedDB transaction aborted')),
      { once: true },
    );
    transaction.addEventListener(
      'error',
      () => reject(transaction.error ?? new Error('IndexedDB transaction failed')),
      { once: true },
    );
  });
}

function recordsMatch(left: OutboxEventDraft, right: QueuedOutboxEvent): boolean {
  return (
    left.eventId === right.eventId &&
    left.eventType === right.eventType &&
    left.sessionId === right.sessionId &&
    left.exhibitId === right.exhibitId &&
    left.occurredAt === right.occurredAt &&
    left.schemaVersion === right.schemaVersion &&
    left.contentVersion === right.contentVersion &&
    left.locale === right.locale &&
    JSON.stringify(left.payload) === JSON.stringify(right.payload)
  );
}

function sequenceMetadataKey(sessionId: string): string {
  return `outbox-sequence:${sessionId}`;
}

function assertAnswerEventMatch(answer: CurrentAnswerInput, event: OutboxEventDraft): void {
  if (
    event.eventType !== 'BEHAVIOR_ANSWER_SET' ||
    answer.sessionId !== event.sessionId ||
    answer.exhibitId !== event.exhibitId ||
    answer.occurredAt !== event.occurredAt ||
    answer.schemaVersion !== event.schemaVersion ||
    answer.contentVersion !== event.contentVersion ||
    answer.locale !== event.locale
  ) {
    throw new Error('Current answer and outbox event must describe the same versioned answer change');
  }
}

/**
 * Native IndexedDB repository for the one-answer projection and ordered event
 * outbox. All writes that change an answer also enqueue its event atomically.
 */
export class CompanionChatOfflineStorage {
  readonly #indexedDB: IDBFactory;
  readonly #databaseName: string;
  readonly #now: () => Date;
  #databasePromise: Promise<IDBDatabase> | undefined;

  constructor(options: CompanionChatOfflineStorageOptions = {}) {
    const indexedDB = options.indexedDB ?? globalThis.indexedDB;
    if (indexedDB === undefined) {
      throw new Error('IndexedDB is unavailable in this browser context');
    }
    this.#indexedDB = indexedDB;
    this.#databaseName = options.databaseName ?? COMPANION_CHAT_OFFLINE_DATABASE_NAME;
    this.#now = options.now ?? (() => new Date());
  }

  async getCurrentAnswer(sessionId: string, exhibitId: string): Promise<CurrentAnswerRecord | undefined> {
    const key = createCurrentAnswerKey(sessionId, exhibitId);
    const database = await this.#open();
    const transaction = database.transaction(OFFLINE_STORE_NAMES.answers, 'readonly');
    const stored = await requestResult(
      transaction.objectStore(OFFLINE_STORE_NAMES.answers).get([...key]),
    );
    return stored === undefined ? undefined : CurrentAnswerRecordSchema.parse(stored);
  }

  async saveCurrentAnswer(
    answerInput: CurrentAnswerInput,
    eventDraft: OutboxEventDraft,
  ): Promise<SavedAnswerAndEvent> {
    const answer = CurrentAnswerInputSchema.parse(answerInput);
    const event = OutboxEventDraftSchema.parse(eventDraft);
    assertAnswerEventMatch(answer, event);

    const database = await this.#open();
    const transaction = database.transaction(
      [OFFLINE_STORE_NAMES.answers, OFFLINE_STORE_NAMES.outbox, OFFLINE_STORE_NAMES.metadata],
      'readwrite',
    );
    const completion = transactionFinished(transaction);
    const outbox = transaction.objectStore(OFFLINE_STORE_NAMES.outbox);
    const existingValue = await requestResult(outbox.get(event.eventId));

    let queuedEvent: QueuedOutboxEvent;
    if (existingValue !== undefined) {
      const existing = QueuedOutboxEventSchema.parse(existingValue);
      if (!recordsMatch(event, existing)) {
        transaction.abort();
        await completion.catch(() => undefined);
        throw new OutboxEventCollisionError(event.eventId);
      }
      queuedEvent = existing;
    } else {
      queuedEvent = await this.#sequenceAndAdd(transaction, event);
    }

    const currentAnswer = CurrentAnswerRecordSchema.parse({
      ...answer,
      eventId: queuedEvent.eventId,
      localSequence: queuedEvent.localSequence,
    });
    transaction.objectStore(OFFLINE_STORE_NAMES.answers).put(currentAnswer);
    await completion;
    return { answer: currentAnswer, event: queuedEvent };
  }

  async enqueueEvent(eventDraft: OutboxEventDraft): Promise<QueuedOutboxEvent> {
    const event = OutboxEventDraftSchema.parse(eventDraft);
    const database = await this.#open();
    const transaction = database.transaction(
      [OFFLINE_STORE_NAMES.outbox, OFFLINE_STORE_NAMES.metadata],
      'readwrite',
    );
    const completion = transactionFinished(transaction);
    const existingValue = await requestResult(
      transaction.objectStore(OFFLINE_STORE_NAMES.outbox).get(event.eventId),
    );

    if (existingValue !== undefined) {
      const existing = QueuedOutboxEventSchema.parse(existingValue);
      if (!recordsMatch(event, existing)) {
        transaction.abort();
        await completion.catch(() => undefined);
        throw new OutboxEventCollisionError(event.eventId);
      }
      await completion;
      return existing;
    }

    const queued = await this.#sequenceAndAdd(transaction, event);
    await completion;
    return queued;
  }

  async listQueuedEvents(sessionId: string): Promise<QueuedOutboxEvent[]> {
    const validSessionId = SessionIdentifierSchema.parse(sessionId);
    const database = await this.#open();
    const transaction = database.transaction(OFFLINE_STORE_NAMES.outbox, 'readonly');
    const index = transaction
      .objectStore(OFFLINE_STORE_NAMES.outbox)
      .index(OUTBOX_SESSION_SEQUENCE_INDEX);
    const values = await requestResult(index.getAll());
    return values
      .map((value) => QueuedOutboxEventSchema.parse(value))
      .filter((event) => event.sessionId === validSessionId)
      .sort((left, right) => left.localSequence - right.localSequence);
  }

  async removeQueuedEvents(sessionId: string, eventIds: readonly string[]): Promise<void> {
    const validSessionId = SessionIdentifierSchema.parse(sessionId);
    const validEventIds = eventIds.map((eventId) => UuidV7Schema.parse(eventId));
    const database = await this.#open();
    const transaction = database.transaction(OFFLINE_STORE_NAMES.outbox, 'readwrite');
    const completion = transactionFinished(transaction);
    const store = transaction.objectStore(OFFLINE_STORE_NAMES.outbox);

    for (const eventId of validEventIds) {
      const existingValue = await requestResult(store.get(eventId));
      if (existingValue !== undefined) {
        const existing = QueuedOutboxEventSchema.parse(existingValue);
        if (existing.sessionId === validSessionId) {
          store.delete(eventId);
        }
      }
    }
    await completion;
  }

  /** Atomically removes every IndexedDB record owned by one expired session. */
  async clearSession(sessionId: string): Promise<void> {
    const validSessionId = SessionIdentifierSchema.parse(sessionId);
    const database = await this.#open();
    const transaction = database.transaction(
      [OFFLINE_STORE_NAMES.answers, OFFLINE_STORE_NAMES.outbox, OFFLINE_STORE_NAMES.metadata],
      'readwrite',
    );
    const completion = transactionFinished(transaction);
    const answers = transaction.objectStore(OFFLINE_STORE_NAMES.answers);
    const outbox = transaction.objectStore(OFFLINE_STORE_NAMES.outbox);
    const metadata = transaction.objectStore(OFFLINE_STORE_NAMES.metadata);
    const answerRequest = answers.getAll();
    const outboxRequest = outbox.getAll();
    const [answerValues, outboxValues] = await Promise.all([
      requestResult(answerRequest),
      requestResult(outboxRequest),
    ]);

    for (const value of answerValues) {
      const answer = CurrentAnswerRecordSchema.parse(value);
      if (answer.sessionId === validSessionId) {
        answers.delete([answer.sessionId, answer.exhibitId]);
      }
    }
    for (const value of outboxValues) {
      const event = QueuedOutboxEventSchema.parse(value);
      if (event.sessionId === validSessionId) outbox.delete(event.eventId);
    }
    metadata.delete(sequenceMetadataKey(validSessionId));
    await completion;
  }

  async close(): Promise<void> {
    const databasePromise = this.#databasePromise;
    this.#databasePromise = undefined;
    if (databasePromise !== undefined) {
      (await databasePromise).close();
    }
  }

  async #sequenceAndAdd(
    transaction: IDBTransaction,
    event: OutboxEventDraft,
  ): Promise<QueuedOutboxEvent> {
    const metadata = transaction.objectStore(OFFLINE_STORE_NAMES.metadata);
    const key = sequenceMetadataKey(event.sessionId);
    const sequenceValue = await requestResult(metadata.get(key));
    const previous = sequenceValue as SequenceMetadataRecord | undefined;
    const localSequence = (previous?.lastSequence ?? 0) + 1;
    const queued = QueuedOutboxEventSchema.parse({
      ...event,
      localSequence,
      enqueuedAt: this.#now().toISOString(),
    });

    await requestResult(transaction.objectStore(OFFLINE_STORE_NAMES.outbox).add(queued));
    metadata.put({ key, lastSequence: localSequence } satisfies SequenceMetadataRecord);
    return queued;
  }

  #open(): Promise<IDBDatabase> {
    this.#databasePromise ??= new Promise((resolve, reject) => {
      const request = this.#indexedDB.open(
        this.#databaseName,
        COMPANION_CHAT_OFFLINE_DATABASE_VERSION,
      );
      request.addEventListener(
        'upgradeneeded',
        () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(OFFLINE_STORE_NAMES.answers)) {
            database.createObjectStore(OFFLINE_STORE_NAMES.answers, {
              keyPath: ['sessionId', 'exhibitId'],
            });
          }
          if (!database.objectStoreNames.contains(OFFLINE_STORE_NAMES.outbox)) {
            const outbox = database.createObjectStore(OFFLINE_STORE_NAMES.outbox, {
              keyPath: 'eventId',
            });
            outbox.createIndex(
              OUTBOX_SESSION_SEQUENCE_INDEX,
              ['sessionId', 'localSequence'],
              { unique: true },
            );
          }
          if (!database.objectStoreNames.contains(OFFLINE_STORE_NAMES.metadata)) {
            database.createObjectStore(OFFLINE_STORE_NAMES.metadata, { keyPath: 'key' });
          }
        },
        { once: true },
      );
      request.addEventListener('success', () => resolve(request.result), { once: true });
      request.addEventListener(
        'error',
        () => reject(request.error ?? new Error('Unable to open Companion Chat offline storage')),
        { once: true },
      );
      request.addEventListener(
        'blocked',
        () => reject(new Error('Companion Chat offline storage upgrade is blocked')),
        { once: true },
      );
    });
    return this.#databasePromise;
  }
}
