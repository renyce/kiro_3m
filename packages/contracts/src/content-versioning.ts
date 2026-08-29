import { z } from 'zod';

const SEMANTIC_VERSION_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;
const IMMUTABLE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._~-]{0,255}$/;
const MUTABLE_VERSION_ALIASES = new Set([
  'active',
  'current',
  'draft',
  'head',
  'latest',
]);

/** Version of the serialized contract, using Semantic Versioning. */
export const SchemaVersionSchema = z
  .string()
  .regex(SEMANTIC_VERSION_PATTERN, 'Schema version must be valid Semantic Versioning');
export type SchemaVersion = z.infer<typeof SchemaVersionSchema>;

/**
 * An immutable publication version. Moving aliases are forbidden because they
 * can silently resolve the same identifier to different approved text.
 */
export const ContentVersionSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(
    IMMUTABLE_ID_PATTERN,
    'Content version must contain only stable identifier characters',
  )
  .refine(
    (version) => !MUTABLE_VERSION_ALIASES.has(version.toLowerCase()),
    'Content version must not be a mutable alias',
  );
export type ContentVersion = z.infer<typeof ContentVersionSchema>;

/** Stable editorial IDs are never paths, queries, or mutable aliases. */
export const ImmutableContentRecordIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .regex(
    IMMUTABLE_ID_PATTERN,
    'Content record ID must contain only stable identifier characters',
  )
  .refine(
    (identifier) => !MUTABLE_VERSION_ALIASES.has(identifier.toLowerCase()),
    'Content record ID must not be a mutable alias',
  );
export type ImmutableContentRecordId = z.infer<
  typeof ImmutableContentRecordIdSchema
>;

export const ContentRecordKindSchema = z.enum([
  'EXHIBIT',
  'FACT',
  'BEHAVIORAL_QUESTION',
  'OPTION',
  'WRAPPER',
]);
export type ContentRecordKind = z.infer<typeof ContentRecordKindSchema>;

/**
 * A complete, immutable identity for guest-facing content. A bare record ID is
 * intentionally insufficient: provenance always includes publication version
 * and locale, and exhibit-owned records include their exhibit scope.
 */
export const ImmutableContentIdentifierSchema = z
  .object({
    kind: ContentRecordKindSchema,
    recordId: ImmutableContentRecordIdSchema,
    contentVersion: ContentVersionSchema,
    locale: z.literal('en'),
    exhibitId: ImmutableContentRecordIdSchema.optional(),
  })
  .strict()
  .superRefine((identifier, context) => {
    const exhibitScoped = identifier.kind !== 'WRAPPER';
    if (exhibitScoped && identifier.exhibitId === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['exhibitId'],
        message: `${identifier.kind} identifiers require exhibit scope`,
      });
    }
    if (!exhibitScoped && identifier.exhibitId !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['exhibitId'],
        message: 'WRAPPER identifiers must not include exhibit scope',
      });
    }
  })
  .readonly();
export type ImmutableContentIdentifier = z.infer<
  typeof ImmutableContentIdentifierSchema
>;

export function createImmutableContentIdentifier(
  identifier: z.input<typeof ImmutableContentIdentifierSchema>,
): ImmutableContentIdentifier {
  return ImmutableContentIdentifierSchema.parse(identifier);
}

interface SemanticVersionParts {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease?: string;
}

function parseSemanticVersion(version: string): SemanticVersionParts | undefined {
  const match = SEMANTIC_VERSION_PATTERN.exec(version);
  if (match === null) {
    return undefined;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    ...(match[4] === undefined ? {} : { prerelease: match[4] }),
  };
}

/**
 * A stable consumer can read stable schemas from the same major version up to
 * its supported minor version. Patch releases do not change serialized shape.
 * Prerelease schemas are isolated and require an exact core/prerelease match so
 * preview shapes cannot leak into stable publication or offline replay paths.
 * Build metadata is intentionally ignored.
 */
export function isSchemaVersionCompatible(
  candidateVersion: string,
  supportedVersion: string,
): boolean {
  const candidate = parseSemanticVersion(candidateVersion);
  const supported = parseSemanticVersion(supportedVersion);

  if (
    candidate === undefined ||
    supported === undefined ||
    candidate.major !== supported.major
  ) {
    return false;
  }

  if (candidate.prerelease !== undefined || supported.prerelease !== undefined) {
    return (
      candidate.minor === supported.minor &&
      candidate.patch === supported.patch &&
      candidate.prerelease === supported.prerelease
    );
  }

  return candidate.minor <= supported.minor;
}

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

export type ContentCompatibilityIssue =
  | 'UNSUPPORTED_SCHEMA_VERSION'
  | 'CONTENT_VERSION_MISMATCH'
  | 'LOCALE_MISMATCH'
  | 'EXHIBIT_SCOPE_MISMATCH';

export type ContentCompatibilityResult =
  | { readonly compatible: true }
  | {
      readonly compatible: false;
      readonly issue: ContentCompatibilityIssue;
      readonly expected: string;
      readonly actual: string | undefined;
    };

/** Fail-closed compatibility validation for bundles, responses, and events. */
export function checkContentCompatibility(
  candidate: VersionedContentScope,
  expectation: ContentCompatibilityExpectation,
): ContentCompatibilityResult {
  if (
    !isSchemaVersionCompatible(
      candidate.schemaVersion,
      expectation.supportedSchemaVersion,
    )
  ) {
    return {
      compatible: false,
      issue: 'UNSUPPORTED_SCHEMA_VERSION',
      expected: expectation.supportedSchemaVersion,
      actual: candidate.schemaVersion,
    };
  }

  if (candidate.contentVersion !== expectation.contentVersion) {
    return {
      compatible: false,
      issue: 'CONTENT_VERSION_MISMATCH',
      expected: expectation.contentVersion,
      actual: candidate.contentVersion,
    };
  }

  if (candidate.locale !== expectation.locale) {
    return {
      compatible: false,
      issue: 'LOCALE_MISMATCH',
      expected: expectation.locale,
      actual: candidate.locale,
    };
  }

  if (
    expectation.exhibitId !== undefined &&
    candidate.exhibitId !== expectation.exhibitId
  ) {
    return {
      compatible: false,
      issue: 'EXHIBIT_SCOPE_MISMATCH',
      expected: expectation.exhibitId,
      actual: candidate.exhibitId,
    };
  }

  return { compatible: true };
}

export class ContentCompatibilityError extends Error {
  readonly issue: ContentCompatibilityIssue;

  constructor(result: Exclude<ContentCompatibilityResult, { compatible: true }>) {
    super(
      `${result.issue}: expected ${result.expected}, received ${result.actual ?? 'missing'}`,
    );
    this.name = 'ContentCompatibilityError';
    this.issue = result.issue;
  }
}

export function assertContentCompatibility(
  candidate: VersionedContentScope,
  expectation: ContentCompatibilityExpectation,
): void {
  const result = checkContentCompatibility(candidate, expectation);
  if (!result.compatible) {
    throw new ContentCompatibilityError(result);
  }
}
