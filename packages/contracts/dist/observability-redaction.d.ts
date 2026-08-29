export type PrivacySafeScalar = string | number | boolean;
export type PrivacySafeRecord = Readonly<Record<string, PrivacySafeScalar>>;
export declare class UnsafeTelemetryFieldError extends Error {
    readonly field: string;
    constructor(field: string);
}
/**
 * Serializes only explicitly allowlisted scalar fields. Sensitive-looking keys
 * are rejected even if accidentally placed on the allowlist.
 */
export declare function serializePrivacySafeRecord(input: Readonly<Record<string, unknown>>, allowedFields: readonly string[]): PrivacySafeRecord;
/** Creates a stable, non-reversible operational surrogate for request/session IDs. */
export declare function createOperationalSurrogate(identifier: string, signingKey: string | Uint8Array): string;
export interface OperationalContextInput {
    readonly requestId?: string;
    readonly sessionId?: string;
}
export interface OperationalContext {
    readonly requestSurrogate?: string;
    readonly sessionSurrogate?: string;
}
/** Retains correlation capability without exposing source identifiers. */
export declare function createOperationalContext(input: OperationalContextInput, signingKey: string | Uint8Array): OperationalContext;
//# sourceMappingURL=observability-redaction.d.ts.map