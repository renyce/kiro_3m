import { createHash } from 'node:crypto';

import { z } from 'zod';

import {
  ApprovalStatusSchema,
  ContentLocaleSchema,
  ExhibitContentBundleSchema,
  type ExhibitContentBundle,
} from './companion-chat.js';
import {
  ContentVersionSchema,
  ImmutableContentRecordIdSchema,
  SchemaVersionSchema,
  checkContentCompatibility,
} from './content-versioning.js';
import type { AnonymousSession } from './session.js';
import { assertSessionActive } from './session.js';

const IsoDateTimeSchema = z.iso.datetime({ offset: true });
const OpaqueCodeSchema = z.string().trim().min(8).max(256);
const IntegrityHashSchema = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const ObjectKeySchema = z.string().trim().min(1).max(1_024);

export const ActiveManifestEntrySchema = z
  .object({
    exhibitId: ImmutableContentRecordIdSchema,
    animalId: ImmutableContentRecordIdSchema,
    opaqueExhibitCode: OpaqueCodeSchema,
    bundleKey: ObjectKeySchema,
    bundleIntegritySha256: IntegrityHashSchema,
    status: ApprovalStatusSchema,
    effectiveAt: IsoDateTimeSchema,
    retiredAt: IsoDateTimeSchema.optional(),
  })
  .strict();
export type ActiveManifestEntry = z.infer<typeof ActiveManifestEntrySchema>;

export const ActiveManifestSchema = z
  .object({
    schemaVersion: SchemaVersionSchema,
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
    publishedAt: IsoDateTimeSchema,
    wrapperBundleKey: ObjectKeySchema,
    wrapperBundleIntegritySha256: IntegrityHashSchema,
    integrityManifestKey: ObjectKeySchema.optional(),
    integrityManifestSha256: IntegrityHashSchema.optional(),
    exhibits: z.array(ActiveManifestEntrySchema).min(1),
  })
  .strict()
  .superRefine((manifest, context) => {
    const codes = new Set<string>();
    const exhibitIds = new Set<string>();
    for (const [index, entry] of manifest.exhibits.entries()) {
      if (codes.has(entry.opaqueExhibitCode)) {
        context.addIssue({
          code: 'custom',
          path: ['exhibits', index, 'opaqueExhibitCode'],
          message: 'Opaque exhibit codes must be unique',
        });
      }
      if (exhibitIds.has(entry.exhibitId)) {
        context.addIssue({
          code: 'custom',
          path: ['exhibits', index, 'exhibitId'],
          message: 'Exhibit IDs must be unique',
        });
      }
      codes.add(entry.opaqueExhibitCode);
      exhibitIds.add(entry.exhibitId);
    }
  });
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

export type ExhibitRouteRejection =
  | 'UNKNOWN_EXHIBIT'
  | 'RETIRED_EXHIBIT'
  | 'UNAPPROVED_EXHIBIT'
  | 'CROSS_VERSION_CONTENT'
  | 'CONTENT_UNAVAILABLE';

export const SAFE_EXHIBIT_ROUTE_ERROR =
  'This exhibit is not available right now. Please check the code or ask nearby park staff.';

export type ExhibitRouteResolution =
  | {
      readonly accepted: true;
      readonly bundle: ExhibitContentBundle;
      readonly firstVisit: boolean;
    }
  | {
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

function reject(reason: ExhibitRouteRejection): ExhibitRouteResolution {
  return Object.freeze({
    accepted: false,
    reason,
    safeMessage: SAFE_EXHIBIT_ROUTE_ERROR,
  });
}

function isRetired(entry: ActiveManifestEntry, now: Date): boolean {
  return (
    entry.status === 'RETIRED' ||
    (entry.retiredAt !== undefined && Date.parse(entry.retiredAt) <= now.getTime())
  );
}

/**
 * Applies route policy after the Wave 1 resolver/repositories have supplied an
 * active manifest and exact object key. It never guesses or substitutes an
 * entry when validation fails.
 */
export async function resolveExhibitRoute(
  input: ResolveExhibitRouteInput,
): Promise<ExhibitRouteResolution> {
  const now = input.now();
  assertSessionActive(input.session, now);

  const parsedManifest = ActiveManifestSchema.safeParse(input.activeManifest);
  if (!parsedManifest.success) {
    return reject('CONTENT_UNAVAILABLE');
  }
  const manifest = parsedManifest.data;
  const code = OpaqueCodeSchema.safeParse(input.opaqueExhibitCode);
  if (!code.success) {
    return reject('UNKNOWN_EXHIBIT');
  }

  const entry = manifest.exhibits.find(
    (candidate) => candidate.opaqueExhibitCode === code.data,
  );
  if (entry === undefined) {
    return reject('UNKNOWN_EXHIBIT');
  }
  if (isRetired(entry, now)) {
    return reject('RETIRED_EXHIBIT');
  }
  if (
    entry.status !== 'APPROVED' ||
    Date.parse(entry.effectiveAt) > now.getTime()
  ) {
    return reject('UNAPPROVED_EXHIBIT');
  }

  const loadedBundle = await input.bundleRepository.load(entry.bundleKey);
  if (loadedBundle === undefined) {
    return reject('CONTENT_UNAVAILABLE');
  }
  const actualIntegrity = `sha256:${createHash('sha256')
    .update(loadedBundle.body, 'utf8')
    .digest('hex')}`;
  if (actualIntegrity !== entry.bundleIntegritySha256) {
    return reject('CONTENT_UNAVAILABLE');
  }
  let rawBundle: unknown;
  try {
    rawBundle = JSON.parse(loadedBundle.body) as unknown;
  } catch {
    return reject('CONTENT_UNAVAILABLE');
  }
  const parsedBundle = ExhibitContentBundleSchema.safeParse(rawBundle);
  if (!parsedBundle.success) {
    return reject('CONTENT_UNAVAILABLE');
  }
  const bundle = parsedBundle.data;
  const compatibility = checkContentCompatibility(bundle, {
    supportedSchemaVersion: manifest.schemaVersion,
    contentVersion: manifest.contentVersion,
    locale: manifest.locale,
    exhibitId: entry.exhibitId,
  });
  if (!compatibility.compatible) {
    return reject('CROSS_VERSION_CONTENT');
  }

  if (
    bundle.opaqueExhibitCode !== entry.opaqueExhibitCode ||
    bundle.animalId !== entry.animalId
  ) {
    return reject('CROSS_VERSION_CONTENT');
  }
  if (
    bundle.status !== 'APPROVED' ||
    bundle.retiredAt !== undefined ||
    Date.parse(bundle.effectiveAt) > now.getTime()
  ) {
    return reject(
      bundle.status === 'RETIRED' || bundle.retiredAt !== undefined
        ? 'RETIRED_EXHIBIT'
        : 'UNAPPROVED_EXHIBIT',
    );
  }

  const leadFact = bundle.facts.find((fact) => fact.factId === bundle.leadFactId);
  if (
    leadFact?.status !== 'APPROVED' ||
    bundle.behavioralQuestion.status !== 'APPROVED' ||
    bundle.behavioralQuestion.learningFactId !== bundle.leadFactId
  ) {
    return reject('CONTENT_UNAVAILABLE');
  }

  const completionNow = input.now();
  assertSessionActive(input.session, completionNow);
  const firstVisit = await input.visitRepository.recordOnce({
    sessionId: input.session.sessionId,
    exhibitId: bundle.exhibitId,
    expiresAt: input.session.expiresAt,
  });
  return Object.freeze({ accepted: true, bundle, firstVisit });
}
