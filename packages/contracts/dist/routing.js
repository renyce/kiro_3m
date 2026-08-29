import { z } from 'zod';
import { ContentLocaleSchema, ApprovalStatusSchema, } from './companion-chat.js';
import { ContentVersionSchema, ImmutableContentRecordIdSchema, SchemaVersionSchema, } from './content-versioning.js';
import { SessionIdSchema } from './session.js';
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
export class ExhibitResolutionError extends Error {
    reason;
    constructor(reason) {
        super(`Exhibit could not be resolved: ${reason}`);
        this.reason = reason;
        this.name = 'ExhibitResolutionError';
    }
}
export class OpaqueExhibitCodeResolver {
    repository;
    constructor(repository) {
        this.repository = repository;
    }
    async resolve(opaqueExhibitCode, locale = 'en') {
        ContentLocaleSchema.parse(locale);
        const manifest = await this.repository.getActive(locale);
        if (manifest === undefined) {
            throw new ExhibitResolutionError('ACTIVE_MANIFEST_UNAVAILABLE');
        }
        const parsed = ActiveExhibitManifestSchema.parse(manifest);
        const entry = parsed.entries.find((candidate) => candidate.opaqueExhibitCode === opaqueExhibitCode);
        if (entry === undefined) {
            throw new ExhibitResolutionError('UNKNOWN_EXHIBIT_CODE');
        }
        if (entry.status !== 'APPROVED' ||
            entry.contentVersion !== parsed.contentVersion ||
            entry.locale !== parsed.locale) {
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
    bindToSession(scope, sessionId) {
        return Object.freeze({
            ...scope,
            sessionId: SessionIdSchema.parse(sessionId),
        });
    }
}
//# sourceMappingURL=routing.js.map