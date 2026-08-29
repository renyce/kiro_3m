import { type ValidPublicationValidationResult } from './publication-validation.js';
import { type ActiveManifest } from './routing-policy.js';
export type Sha256Integrity = `sha256:${string}`;
export interface ValidatedPublicationInput {
    /** Must be the exact successful object returned by validateCuratorPublication. */
    readonly validation: ValidPublicationValidationResult;
    readonly publishedAt: string;
}
export interface PublicationObject {
    readonly key: string;
    readonly body: string;
    readonly integritySha256: Sha256Integrity;
    readonly cacheControl: string;
    readonly contentType: 'application/json';
}
export interface CacheInvalidationArtifact {
    readonly paths: readonly string[];
    readonly reason: 'ACTIVE_MANIFEST_UPDATED';
    readonly contentVersion: string;
}
export interface PublicationOutput {
    readonly immutableObjects: readonly PublicationObject[];
    readonly activeManifestObject: PublicationObject;
    readonly activeManifest: ActiveManifest;
    readonly invalidation: CacheInvalidationArtifact;
}
export declare class PublicationOutputError extends Error {
    constructor(message: string);
}
export declare function canonicalJson(value: unknown): string;
export declare function sha256Integrity(value: string): Sha256Integrity;
/** Produces deterministic immutable objects plus the only mutable active pointer. */
export declare function createPublicationOutput(input: ValidatedPublicationInput): PublicationOutput;
//# sourceMappingURL=publication-output.d.ts.map