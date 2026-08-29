import { z } from 'zod';

export const SESSION_LIFETIME_HOURS = 48;
export const SESSION_LIFETIME_MS =
  SESSION_LIFETIME_HOURS * 60 * 60 * 1_000;

const SESSION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCATOR_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;
const MINIMUM_SIGNING_KEY_BYTES = 32;
const IsoDateTimeSchema = z.iso.datetime({ offset: true });

export const SessionIdSchema = z
  .string()
  .regex(SESSION_ID_PATTERN, 'Session ID must be a UUID');
export type SessionId = z.infer<typeof SessionIdSchema>;

/**
 * Anonymous sessions deliberately contain no name, email, social handle,
 * precise location, consent, OAuth, or route state.
 */
export const AnonymousSessionSchema = z
  .object({
    sessionId: SessionIdSchema,
    kind: z.literal('ANONYMOUS'),
    createdAt: IsoDateTimeSchema,
    expiresAt: IsoDateTimeSchema,
    ttlEpochSeconds: z.number().int().nonnegative(),
  })
  .strict()
  .superRefine((session, context) => {
    const createdAt = Date.parse(session.createdAt);
    const expiresAt = Date.parse(session.expiresAt);

    if (expiresAt - createdAt !== SESSION_LIFETIME_MS) {
      context.addIssue({
        code: 'custom',
        path: ['expiresAt'],
        message: 'Session expiry must be exactly 48 hours after creation',
      });
    }

    if (session.ttlEpochSeconds !== Math.floor(expiresAt / 1_000)) {
      context.addIssue({
        code: 'custom',
        path: ['ttlEpochSeconds'],
        message: 'DynamoDB TTL must match the immutable session expiry',
      });
    }
  })
  .readonly();
export type AnonymousSession = z.infer<typeof AnonymousSessionSchema>;

export interface ServerClock {
  now(): Date;
}

export interface SessionIdGenerator {
  generate(): SessionId;
}

export const systemClock: ServerClock = Object.freeze({
  now: () => new Date(),
});

export const secureSessionIdGenerator: SessionIdGenerator = Object.freeze({
  generate: () => SessionIdSchema.parse(globalThis.crypto.randomUUID()),
});

/** Creates expiry from trusted server time; callers cannot supply expiresAt. */
export function createAnonymousSession(
  clock: ServerClock = systemClock,
  idGenerator: SessionIdGenerator = secureSessionIdGenerator,
): AnonymousSession {
  const createdAt = clock.now();
  const createdAtMilliseconds = createdAt.getTime();

  if (!Number.isFinite(createdAtMilliseconds)) {
    throw new RangeError('Server clock returned an invalid date');
  }

  const expiresAt = new Date(createdAtMilliseconds + SESSION_LIFETIME_MS);
  const session = AnonymousSessionSchema.parse({
    sessionId: idGenerator.generate(),
    kind: 'ANONYMOUS',
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
    ttlEpochSeconds: Math.floor(expiresAt.getTime() / 1_000),
  });

  return Object.freeze(session);
}

export function isSessionActive(
  session: AnonymousSession,
  serverNow: Date,
): boolean {
  const now = serverNow.getTime();
  if (!Number.isFinite(now)) {
    throw new RangeError('Server clock returned an invalid date');
  }

  return now < Date.parse(session.expiresAt);
}

export class SessionExpiredError extends Error {
  constructor() {
    super('Session has expired');
    this.name = 'SessionExpiredError';
  }
}

export function assertSessionActive(
  session: AnonymousSession,
  serverNow: Date,
): void {
  if (!isSessionActive(session, serverNow)) {
    throw new SessionExpiredError();
  }
}

/**
 * DynamoDB uses the TTL field only for eventual physical cleanup. Consumers
 * must call assertSessionActive before returning or mutating guest state.
 */
export interface DynamoDbSessionItem {
  readonly pk: string;
  readonly sk: 'SESSION';
  readonly entityType: 'ANONYMOUS_SESSION';
  readonly sessionId: SessionId;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly ttlEpochSeconds: number;
}

const DynamoDbSessionItemSchema = z
  .object({
    pk: z.string(),
    sk: z.literal('SESSION'),
    entityType: z.literal('ANONYMOUS_SESSION'),
    sessionId: SessionIdSchema,
    createdAt: IsoDateTimeSchema,
    expiresAt: IsoDateTimeSchema,
    ttlEpochSeconds: z.number().int().nonnegative(),
  })
  .strict()
  .superRefine((item, context) => {
    if (item.pk !== sessionPartitionKey(item.sessionId)) {
      context.addIssue({
        code: 'custom',
        path: ['pk'],
        message: 'Session partition key does not match sessionId',
      });
    }
  });

export interface DynamoDbSessionKey {
  readonly pk: string;
  readonly sk: 'SESSION';
}

/** Minimal SDK-independent boundary implemented by the later DynamoDB adapter. */
export interface DynamoDbSessionPersistence {
  putIfAbsent(item: DynamoDbSessionItem): Promise<boolean>;
  get(key: DynamoDbSessionKey): Promise<unknown | undefined>;
}

export interface AnonymousSessionRepository {
  create(session: AnonymousSession): Promise<void>;
  getById(sessionId: SessionId): Promise<AnonymousSession | undefined>;
}

export class SessionAlreadyExistsError extends Error {
  constructor(sessionId: SessionId) {
    super(`Session already exists: ${sessionId}`);
    this.name = 'SessionAlreadyExistsError';
  }
}

export function sessionPartitionKey(sessionId: SessionId): string {
  return `SESSION#${SessionIdSchema.parse(sessionId)}`;
}

export function toDynamoDbSessionItem(
  session: AnonymousSession,
): DynamoDbSessionItem {
  const parsed = AnonymousSessionSchema.parse(session);
  return Object.freeze({
    pk: sessionPartitionKey(parsed.sessionId),
    sk: 'SESSION',
    entityType: 'ANONYMOUS_SESSION',
    sessionId: parsed.sessionId,
    createdAt: parsed.createdAt,
    expiresAt: parsed.expiresAt,
    ttlEpochSeconds: parsed.ttlEpochSeconds,
  });
}

export function fromDynamoDbSessionItem(item: unknown): AnonymousSession {
  const parsed = DynamoDbSessionItemSchema.parse(item);
  return Object.freeze(
    AnonymousSessionSchema.parse({
      sessionId: parsed.sessionId,
      kind: 'ANONYMOUS',
      createdAt: parsed.createdAt,
      expiresAt: parsed.expiresAt,
      ttlEpochSeconds: parsed.ttlEpochSeconds,
    }),
  );
}

export class DynamoDbAnonymousSessionRepository
  implements AnonymousSessionRepository
{
  constructor(private readonly persistence: DynamoDbSessionPersistence) {}

  async create(session: AnonymousSession): Promise<void> {
    const item = toDynamoDbSessionItem(session);
    const created = await this.persistence.putIfAbsent(item);
    if (!created) {
      throw new SessionAlreadyExistsError(session.sessionId);
    }
  }

  async getById(
    sessionId: SessionId,
  ): Promise<AnonymousSession | undefined> {
    const parsedSessionId = SessionIdSchema.parse(sessionId);
    const item = await this.persistence.get({
      pk: sessionPartitionKey(parsedSessionId),
      sk: 'SESSION',
    });

    return item === undefined ? undefined : fromDynamoDbSessionItem(item);
  }
}

const SessionLocatorPayloadSchema = z
  .object({
    version: z.literal(1),
    sessionId: SessionIdSchema,
  })
  .strict();

type LocatorSigningKey = string | Uint8Array;

function normalizeSigningKey(key: LocatorSigningKey): Uint8Array<ArrayBuffer> {
  const source =
    typeof key === 'string' ? new TextEncoder().encode(key) : key;
  if (source.byteLength < MINIMUM_SIGNING_KEY_BYTES) {
    throw new RangeError(
      `Session locator signing key must be at least ${MINIMUM_SIGNING_KEY_BYTES} bytes`,
    );
  }

  const normalized = new Uint8Array(source.byteLength);
  normalized.set(source);
  return normalized;
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/u, '');
}

function decodeCanonicalBase64Url(
  segment: string,
): Uint8Array<ArrayBuffer> {
  if (!LOCATOR_SEGMENT_PATTERN.test(segment)) {
    throw new SessionLocatorError();
  }

  try {
    const base64 = segment.replaceAll('-', '+').replaceAll('_', '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const binary = atob(padded);
    const decoded = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      decoded[index] = binary.charCodeAt(index);
    }

    if (encodeBase64Url(decoded) !== segment) {
      throw new SessionLocatorError();
    }
    return decoded;
  } catch (error) {
    if (error instanceof SessionLocatorError) {
      throw error;
    }
    throw new SessionLocatorError();
  }
}

async function importSigningKey(
  signingKey: LocatorSigningKey,
): Promise<CryptoKey> {
  const normalized = normalizeSigningKey(signingKey);
  return globalThis.crypto.subtle.importKey(
    'raw',
    normalized.buffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export class SessionLocatorError extends Error {
  constructor() {
    super('Session locator is invalid');
    this.name = 'SessionLocatorError';
  }
}

export async function signSessionLocator(
  sessionId: SessionId,
  signingKey: LocatorSigningKey,
): Promise<string> {
  const payloadBytes = new TextEncoder().encode(
    JSON.stringify({
      version: 1,
      sessionId: SessionIdSchema.parse(sessionId),
    }),
  );
  const payload = encodeBase64Url(payloadBytes);
  const signature = new Uint8Array(
    await globalThis.crypto.subtle.sign(
      'HMAC',
      await importSigningKey(signingKey),
      new TextEncoder().encode(payload),
    ),
  );

  return `${payload}.${encodeBase64Url(signature)}`;
}

export async function verifySessionLocator(
  locator: string,
  signingKey: LocatorSigningKey,
): Promise<SessionId> {
  const segments = locator.split('.');
  if (segments.length !== 2) {
    throw new SessionLocatorError();
  }

  const payloadSegment = segments[0];
  const signatureSegment = segments[1];
  if (payloadSegment === undefined || signatureSegment === undefined) {
    throw new SessionLocatorError();
  }

  const suppliedSignature = decodeCanonicalBase64Url(signatureSegment);
  const valid = await globalThis.crypto.subtle.verify(
    'HMAC',
    await importSigningKey(signingKey),
    suppliedSignature.buffer,
    new TextEncoder().encode(payloadSegment),
  );
  if (!valid) {
    throw new SessionLocatorError();
  }

  try {
    const payload = SessionLocatorPayloadSchema.parse(
      JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(
          decodeCanonicalBase64Url(payloadSegment),
        ),
      ),
    );
    return payload.sessionId;
  } catch (error) {
    if (error instanceof SessionLocatorError) {
      throw error;
    }
    throw new SessionLocatorError();
  }
}

export class SessionNotFoundError extends Error {
  constructor() {
    super('Session was not found');
    this.name = 'SessionNotFoundError';
  }
}

export interface AnonymousSessionAccess {
  readonly session: AnonymousSession;
  readonly locator: string;
  readonly resumed: boolean;
}

/**
 * Owns the only paths that return an anonymous session. Existing state is
 * checked against server time before it is returned; an absent browser locator
 * creates a fresh guest session without device fingerprinting.
 */
export class AnonymousSessionService {
  private readonly signingKey: Uint8Array<ArrayBuffer>;

  constructor(
    private readonly repository: AnonymousSessionRepository,
    signingKey: LocatorSigningKey,
    private readonly clock: ServerClock = systemClock,
    private readonly idGenerator: SessionIdGenerator = secureSessionIdGenerator,
  ) {
    this.signingKey = normalizeSigningKey(signingKey);
  }

  async resumeOrCreate(locator?: string): Promise<AnonymousSessionAccess> {
    if (locator !== undefined) {
      try {
        const session = await this.requireActive(locator);
        return Object.freeze({ session, locator, resumed: true });
      } catch (error) {
        if (
          !(error instanceof SessionLocatorError) &&
          !(error instanceof SessionNotFoundError) &&
          !(error instanceof SessionExpiredError)
        ) {
          throw error;
        }
      }
    }

    const session = createAnonymousSession(this.clock, this.idGenerator);
    await this.repository.create(session);
    return Object.freeze({
      session,
      locator: await signSessionLocator(session.sessionId, this.signingKey),
      resumed: false,
    });
  }

  async requireActive(locator: string): Promise<AnonymousSession> {
    const sessionId = await verifySessionLocator(locator, this.signingKey);
    const session = await this.repository.getById(sessionId);
    if (session === undefined) {
      throw new SessionNotFoundError();
    }

    assertSessionActive(session, this.clock.now());
    return session;
  }
}
