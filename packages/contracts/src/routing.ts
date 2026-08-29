import { z } from 'zod';

import {
  ContentLocaleSchema,
  ApprovalStatusSchema,
} from './companion-chat.js';
import {
  ContentVersionSchema,
  ImmutableContentRecordIdSchema,
  SchemaVersionSchema,
} from './content-versioning.js';
import { SessionIdSchema, type SessionId } from './session.js';

const CoreManifestEntrySchema = z
  .object({
    exhibitId: ImmutableContentRecordIdSchema,
    animalId: ImmutableContentRecordIdSchema,
    opaqueExhibitCode: z.string().trim().min(8).max(256),
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
    status: ApprovalStatusSchema,
    leadContentAvailable: z.boolean(),
    bundleKey: z.string().trim().min(1),
  })
  .strict()
  .readonly();
export type ResolvableManifestEntry = z.infer<typeof CoreManifestEntrySchema>;

export const ActiveExhibitManifestSchema = z
  .object({
    manifestId: z.string().trim().min(1).max(256),
    schemaVersion: SchemaVersionSchema,
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
    publishedAt: z.iso.datetime({ offset: true }),
    entries: z.array(CoreManifestEntrySchema),
  })
  .strict()
  .readonly();
export type ActiveExhibitManifest = z.infer<typeof ActiveExhibitManifestSchema>;

export interface ActiveManifestRepository {
  getActive(locale: 'en'): Promise<ActiveExhibitManifest | undefined>;
}

export type ExhibitResolutionFailure =
  | 'ACTIVE_MANIFEST_UNAVAILABLE'
  | 'UNKNOWN_EXHIBIT_CODE'
  | 'EXHIBIT_NOT_APPROVED'
  | 'LEAD_CONTENT_UNAVAILABLE';

export class ExhibitResolutionError extends Error {
  constructor(readonly reason: ExhibitResolutionFailure) {
    super(`Exhibit could not be resolved: ${reason}`);
    this.name = 'ExhibitResolutionError';
  }
}

export interface ResolvedExhibitScope {
  readonly manifestId: string;
  readonly manifestPublishedAt: string;
  readonly schemaVersion: string;
  readonly exhibitId: string;
  readonly animalId: string;
  readonly contentVersion: string;
  readonly locale: 'en';
  readonly bundleKey: string;
  readonly profileContributionEnabled: true;
}

export interface SessionBoundExhibitScope extends ResolvedExhibitScope {
  readonly sessionId: SessionId;
}

export class OpaqueExhibitCodeResolver {
  constructor(private readonly repository: ActiveManifestRepository) {}

  async resolve(
    opaqueExhibitCode: string,
    locale: 'en' = 'en',
  ): Promise<ResolvedExhibitScope> {
    ContentLocaleSchema.parse(locale);
    const manifest = await this.repository.getActive(locale);
    if (manifest === undefined) {
      throw new ExhibitResolutionError('ACTIVE_MANIFEST_UNAVAILABLE');
    }
    const parsed = ActiveExhibitManifestSchema.parse(manifest);
    const entry = parsed.entries.find(
      (candidate) => candidate.opaqueExhibitCode === opaqueExhibitCode,
    );
    if (entry === undefined) {
      throw new ExhibitResolutionError('UNKNOWN_EXHIBIT_CODE');
    }
    if (
      entry.status !== 'APPROVED' ||
      entry.contentVersion !== parsed.contentVersion ||
      entry.locale !== parsed.locale
    ) {
      throw new ExhibitResolutionError('EXHIBIT_NOT_APPROVED');
    }
    if (!entry.leadContentAvailable) {
      throw new ExhibitResolutionError('LEAD_CONTENT_UNAVAILABLE');
    }
    return Object.freeze({
      manifestId: parsed.manifestId,
      manifestPublishedAt: parsed.publishedAt,
      schemaVersion: parsed.schemaVersion,
      exhibitId: entry.exhibitId,
      animalId: entry.animalId,
      contentVersion: entry.contentVersion,
      locale: entry.locale,
      bundleKey: entry.bundleKey,
      profileContributionEnabled: true,
    });
  }

  bindToSession(
    scope: ResolvedExhibitScope,
    sessionId: SessionId,
  ): SessionBoundExhibitScope {
    return Object.freeze({
      ...scope,
      sessionId: SessionIdSchema.parse(sessionId),
    });
  }
}
