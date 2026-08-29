import { Buffer } from 'node:buffer';
import { createHmac } from 'node:crypto';

export type PrivacySafeScalar = string | number | boolean;
export type PrivacySafeRecord = Readonly<Record<string, PrivacySafeScalar>>;

const FORBIDDEN_FIELD_PATTERN =
  /(?:question|prompt|raw|oauth|token|authorization|cookie|email|name|handle|location|answerLabel|answerText|providerSubject|requestId|sessionId|accountId|guestId|userId|deviceId|ipAddress)/i;
const MINIMUM_SURROGATE_KEY_BYTES = 32;

export class UnsafeTelemetryFieldError extends Error {
  readonly field: string;

  constructor(field: string) {
    super(`Telemetry field is not permitted: ${field}`);
    this.name = 'UnsafeTelemetryFieldError';
    this.field = field;
  }
}

function assertAllowedField(key: string): void {
  if (FORBIDDEN_FIELD_PATTERN.test(key)) {
    throw new UnsafeTelemetryFieldError(key);
  }
}

function assertSafeScalar(key: string, value: unknown): asserts value is PrivacySafeScalar {
  if (
    (typeof value !== 'string' &&
      typeof value !== 'number' &&
      typeof value !== 'boolean') ||
    (typeof value === 'number' && !Number.isFinite(value))
  ) {
    throw new UnsafeTelemetryFieldError(key);
  }
}

/**
 * Serializes only explicitly allowlisted scalar fields. Sensitive-looking keys
 * are rejected even if accidentally placed on the allowlist.
 */
export function serializePrivacySafeRecord(
  input: Readonly<Record<string, unknown>>,
  allowedFields: readonly string[],
): PrivacySafeRecord {
  const serialized: Record<string, PrivacySafeScalar> = Object.create(null);
  for (const key of allowedFields) {
    assertAllowedField(key);
    const value = input[key];
    if (value === undefined) {
      continue;
    }
    assertSafeScalar(key, value);
    serialized[key] = value;
  }
  return Object.freeze(serialized);
}

/** Creates a stable, non-reversible operational surrogate for request/session IDs. */
export function createOperationalSurrogate(
  identifier: string,
  signingKey: string | Uint8Array,
): string {
  const key = Buffer.from(signingKey);
  if (key.byteLength < MINIMUM_SURROGATE_KEY_BYTES) {
    throw new RangeError(
      `Telemetry surrogate key must be at least ${MINIMUM_SURROGATE_KEY_BYTES} bytes`,
    );
  }
  if (identifier.trim().length === 0) {
    throw new RangeError('Telemetry surrogate input must not be empty');
  }
  return createHmac('sha256', key).update(identifier).digest('base64url').slice(0, 22);
}

export interface OperationalContextInput {
  readonly requestId?: string;
  readonly sessionId?: string;
}

export interface OperationalContext {
  readonly requestSurrogate?: string;
  readonly sessionSurrogate?: string;
}

/** Retains correlation capability without exposing source identifiers. */
export function createOperationalContext(
  input: OperationalContextInput,
  signingKey: string | Uint8Array,
): OperationalContext {
  return Object.freeze({
    ...(input.requestId === undefined
      ? {}
      : { requestSurrogate: createOperationalSurrogate(input.requestId, signingKey) }),
    ...(input.sessionId === undefined
      ? {}
      : { sessionSurrogate: createOperationalSurrogate(input.sessionId, signingKey) }),
  });
}
