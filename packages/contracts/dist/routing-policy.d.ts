import { z } from 'zod';
import { type ExhibitContentBundle } from './companion-chat.js';
import type { AnonymousSession } from './session.js';
export declare const ActiveManifestEntrySchema: z.ZodObject<{
    exhibitId: z.ZodString;
    animalId: z.ZodString;
    opaqueExhibitCode: z.ZodString;
    bundleKey: z.ZodString;
    bundleIntegritySha256: z.ZodString;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
    effectiveAt: z.ZodISODateTime;
    retiredAt: z.ZodOptional<z.ZodISODateTime>;
}, z.core.$strict>;
export type ActiveManifestEntry = z.infer<typeof ActiveManifestEntrySchema>;
export declare const ActiveManifestSchema: z.ZodObject<{
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    publishedAt: z.ZodISODateTime;
    wrapperBundleKey: z.ZodString;
    wrapperBundleIntegritySha256: z.ZodString;
    integrityManifestKey: z.ZodOptional<z.ZodString>;
    integrityManifestSha256: z.ZodOptional<z.ZodString>;
    exhibits: z.ZodArray<z.ZodObject<{
        exhibitId: z.ZodString;
        animalId: z.ZodString;
        opaqueExhibitCode: z.ZodString;
        bundleKey: z.ZodString;
        bundleIntegritySha256: z.ZodString;
        status: z.ZodEnum<{
            APPROVED: "APPROVED";
            DRAFT: "DRAFT";
            IN_REVIEW: "IN_REVIEW";
            RETIRED: "RETIRED";
        }>;
        effectiveAt: z.ZodISODateTime;
        retiredAt: z.ZodOptional<z.ZodISODateTime>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ActiveManifest = z.infer<typeof ActiveManifestSchema>;
export interface LoadedExhibitBundle {
    /** Exact UTF-8 object bytes loaded from the manifest's immutable key. */
    readonly body: string;
}
export interface ExhibitBundleRepository {
    load(bundleKey: string): Promise<LoadedExhibitBundle | undefined>;
}
/** Returns true only when this call records the first visit for the session. */
export interface ExhibitVisitRepository {
    /** Must atomically reject when repository server time is at or after expiresAt. */
    recordOnce(input: {
        readonly sessionId: string;
        readonly exhibitId: string;
        readonly expiresAt: string;
    }): Promise<boolean>;
}
export type ExhibitRouteRejection = 'UNKNOWN_EXHIBIT' | 'RETIRED_EXHIBIT' | 'UNAPPROVED_EXHIBIT' | 'CROSS_VERSION_CONTENT' | 'CONTENT_UNAVAILABLE';
export declare const SAFE_EXHIBIT_ROUTE_ERROR = "This exhibit is not available right now. Please check the code or ask nearby park staff.";
export type ExhibitRouteResolution = {
    readonly accepted: true;
    readonly bundle: ExhibitContentBundle;
    readonly firstVisit: boolean;
} | {
    readonly accepted: false;
    readonly reason: ExhibitRouteRejection;
    readonly safeMessage: typeof SAFE_EXHIBIT_ROUTE_ERROR;
};
export interface ResolveExhibitRouteInput {
    readonly opaqueExhibitCode: string;
    readonly activeManifest: unknown;
    readonly session: AnonymousSession;
    readonly now: () => Date;
    readonly bundleRepository: ExhibitBundleRepository;
    readonly visitRepository: ExhibitVisitRepository;
}
/**
 * Applies route policy after the Wave 1 resolver/repositories have supplied an
 * active manifest and exact object key. It never guesses or substitutes an
 * entry when validation fails.
 */
export declare function resolveExhibitRoute(input: ResolveExhibitRouteInput): Promise<ExhibitRouteResolution>;
//# sourceMappingURL=routing-policy.d.ts.map