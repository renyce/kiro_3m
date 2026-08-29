import { z } from 'zod';
/** Version of the serialized contract, using Semantic Versioning. */
export declare const SchemaVersionSchema: z.ZodString;
export type SchemaVersion = z.infer<typeof SchemaVersionSchema>;
/**
 * An immutable publication version. Moving aliases are forbidden because they
 * can silently resolve the same identifier to different approved text.
 */
export declare const ContentVersionSchema: z.ZodString;
export type ContentVersion = z.infer<typeof ContentVersionSchema>;
/** Stable editorial IDs are never paths, queries, or mutable aliases. */
export declare const ImmutableContentRecordIdSchema: z.ZodString;
export type ImmutableContentRecordId = z.infer<typeof ImmutableContentRecordIdSchema>;
export declare const ContentRecordKindSchema: z.ZodEnum<{
    BEHAVIORAL_QUESTION: "BEHAVIORAL_QUESTION";
    EXHIBIT: "EXHIBIT";
    FACT: "FACT";
    OPTION: "OPTION";
    WRAPPER: "WRAPPER";
}>;
export type ContentRecordKind = z.infer<typeof ContentRecordKindSchema>;
/**
 * A complete, immutable identity for guest-facing content. A bare record ID is
 * intentionally insufficient: provenance always includes publication version
 * and locale, and exhibit-owned records include their exhibit scope.
 */
export declare const ImmutableContentIdentifierSchema: z.ZodReadonly<z.ZodObject<{
    kind: z.ZodEnum<{
        BEHAVIORAL_QUESTION: "BEHAVIORAL_QUESTION";
        EXHIBIT: "EXHIBIT";
        FACT: "FACT";
        OPTION: "OPTION";
        WRAPPER: "WRAPPER";
    }>;
    recordId: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    exhibitId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>>;
export type ImmutableContentIdentifier = z.infer<typeof ImmutableContentIdentifierSchema>;
export declare function createImmutableContentIdentifier(identifier: z.input<typeof ImmutableContentIdentifierSchema>): ImmutableContentIdentifier;
/**
 * A stable consumer can read stable schemas from the same major version up to
 * its supported minor version. Patch releases do not change serialized shape.
 * Prerelease schemas are isolated and require an exact core/prerelease match so
 * preview shapes cannot leak into stable publication or offline replay paths.
 * Build metadata is intentionally ignored.
 */
export declare function isSchemaVersionCompatible(candidateVersion: string, supportedVersion: string): boolean;
export interface VersionedContentScope {
    readonly schemaVersion: string;
    readonly contentVersion: string;
    readonly locale: string;
    readonly exhibitId?: string;
}
export interface ContentCompatibilityExpectation {
    readonly supportedSchemaVersion: string;
    readonly contentVersion: string;
    readonly locale: string;
    readonly exhibitId?: string;
}
export type ContentCompatibilityIssue = 'UNSUPPORTED_SCHEMA_VERSION' | 'CONTENT_VERSION_MISMATCH' | 'LOCALE_MISMATCH' | 'EXHIBIT_SCOPE_MISMATCH';
export type ContentCompatibilityResult = {
    readonly compatible: true;
} | {
    readonly compatible: false;
    readonly issue: ContentCompatibilityIssue;
    readonly expected: string;
    readonly actual: string | undefined;
};
/** Fail-closed compatibility validation for bundles, responses, and events. */
export declare function checkContentCompatibility(candidate: VersionedContentScope, expectation: ContentCompatibilityExpectation): ContentCompatibilityResult;
export declare class ContentCompatibilityError extends Error {
    readonly issue: ContentCompatibilityIssue;
    constructor(result: Exclude<ContentCompatibilityResult, {
        compatible: true;
    }>);
}
export declare function assertContentCompatibility(candidate: VersionedContentScope, expectation: ContentCompatibilityExpectation): void;
//# sourceMappingURL=content-versioning.d.ts.map