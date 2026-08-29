import { z } from 'zod';
import { type SessionId } from './session.js';
declare const CoreManifestEntrySchema: z.ZodReadonly<z.ZodObject<{
    exhibitId: z.ZodString;
    animalId: z.ZodString;
    opaqueExhibitCode: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
    leadContentAvailable: z.ZodBoolean;
    bundleKey: z.ZodString;
}, z.core.$strict>>;
export type ResolvableManifestEntry = z.infer<typeof CoreManifestEntrySchema>;
export declare const ActiveExhibitManifestSchema: z.ZodReadonly<z.ZodObject<{
    manifestId: z.ZodString;
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    publishedAt: z.ZodISODateTime;
    entries: z.ZodArray<z.ZodReadonly<z.ZodObject<{
        exhibitId: z.ZodString;
        animalId: z.ZodString;
        opaqueExhibitCode: z.ZodString;
        contentVersion: z.ZodString;
        locale: z.ZodLiteral<"en">;
        status: z.ZodEnum<{
            APPROVED: "APPROVED";
            DRAFT: "DRAFT";
            IN_REVIEW: "IN_REVIEW";
            RETIRED: "RETIRED";
        }>;
        leadContentAvailable: z.ZodBoolean;
        bundleKey: z.ZodString;
    }, z.core.$strict>>>;
}, z.core.$strict>>;
export type ActiveExhibitManifest = z.infer<typeof ActiveExhibitManifestSchema>;
export interface ActiveManifestRepository {
    getActive(locale: 'en'): Promise<ActiveExhibitManifest | undefined>;
}
export type ExhibitResolutionFailure = 'ACTIVE_MANIFEST_UNAVAILABLE' | 'UNKNOWN_EXHIBIT_CODE' | 'EXHIBIT_NOT_APPROVED' | 'LEAD_CONTENT_UNAVAILABLE';
export declare class ExhibitResolutionError extends Error {
    readonly reason: ExhibitResolutionFailure;
    constructor(reason: ExhibitResolutionFailure);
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
export declare class OpaqueExhibitCodeResolver {
    private readonly repository;
    constructor(repository: ActiveManifestRepository);
    resolve(opaqueExhibitCode: string, locale?: 'en'): Promise<ResolvedExhibitScope>;
    bindToSession(scope: ResolvedExhibitScope, sessionId: SessionId): SessionBoundExhibitScope;
}
export {};
//# sourceMappingURL=routing.d.ts.map