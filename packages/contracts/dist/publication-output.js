import { createHash } from 'node:crypto';
import { ChatWrapperBundleSchema, ExhibitContentBundleSchema, } from './companion-chat.js';
import { isAuthenticatedPublicationValidation, } from './publication-validation.js';
import { ActiveManifestSchema, } from './routing-policy.js';
export class PublicationOutputError extends Error {
    constructor(message) {
        super(message);
        this.name = 'PublicationOutputError';
    }
}
function canonicalize(value) {
    if (Array.isArray(value))
        return value.map(canonicalize);
    if (value !== null && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value)
            .filter(([, child]) => child !== undefined)
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([key, child]) => [key, canonicalize(child)]));
    }
    return value;
}
export function canonicalJson(value) {
    return `${JSON.stringify(canonicalize(value))}\n`;
}
export function sha256Integrity(value) {
    return `sha256:${createHash('sha256').update(value, 'utf8').digest('hex')}`;
}
function digestSuffix(integrity) {
    return integrity.slice('sha256:'.length);
}
function deepFreeze(value) {
    if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
        for (const child of Object.values(value)) {
            deepFreeze(child);
        }
        Object.freeze(value);
    }
    return value;
}
function assertPublicationSemantics(exhibits, wrappers) {
    if (exhibits.length === 0) {
        throw new PublicationOutputError('At least one validated exhibit is required');
    }
    const exhibitIds = new Set();
    const codes = new Set();
    for (const exhibit of exhibits) {
        ExhibitContentBundleSchema.parse(exhibit);
        if (exhibit.contentVersion !== wrappers.contentVersion ||
            exhibit.schemaVersion !== wrappers.schemaVersion ||
            exhibit.locale !== wrappers.locale) {
            throw new PublicationOutputError('Exhibits and wrappers must share one version and locale');
        }
        if (exhibit.status !== 'APPROVED' || exhibit.retiredAt !== undefined) {
            throw new PublicationOutputError(`Exhibit ${exhibit.exhibitId} is not publishable`);
        }
        if (exhibitIds.has(exhibit.exhibitId) || codes.has(exhibit.opaqueExhibitCode)) {
            throw new PublicationOutputError('Exhibit IDs and opaque route codes must be unique');
        }
        exhibitIds.add(exhibit.exhibitId);
        codes.add(exhibit.opaqueExhibitCode);
    }
    ChatWrapperBundleSchema.parse(wrappers);
}
/** Produces deterministic immutable objects plus the only mutable active pointer. */
export function createPublicationOutput(input) {
    if (!isAuthenticatedPublicationValidation(input.validation)) {
        throw new PublicationOutputError('Publication input was not produced by curator publication validation');
    }
    const wrappers = ChatWrapperBundleSchema.parse(input.validation.wrappers);
    const exhibits = input.validation.exhibits.map((bundle) => ExhibitContentBundleSchema.parse(bundle));
    assertPublicationSemantics(exhibits, wrappers);
    const prefix = `companion-chat/${wrappers.contentVersion}/${wrappers.locale}`;
    const exhibitObjects = exhibits.map((bundle) => {
        const body = canonicalJson(bundle);
        const integrity = sha256Integrity(body);
        return Object.freeze({
            key: `${prefix}/exhibits/${bundle.exhibitId}.${digestSuffix(integrity)}.json`,
            body,
            integritySha256: integrity,
            cacheControl: 'public, max-age=31536000, immutable',
            contentType: 'application/json',
        });
    });
    const wrapperBody = canonicalJson(wrappers);
    const wrapperIntegrity = sha256Integrity(wrapperBody);
    const wrapperObject = Object.freeze({
        key: `${prefix}/wrappers.${digestSuffix(wrapperIntegrity)}.json`,
        body: wrapperBody,
        integritySha256: wrapperIntegrity,
        cacheControl: 'public, max-age=31536000, immutable',
        contentType: 'application/json',
    });
    const integrityBody = canonicalJson({
        schemaVersion: wrappers.schemaVersion,
        contentVersion: wrappers.contentVersion,
        locale: wrappers.locale,
        publishedAt: input.publishedAt,
        objects: [...exhibitObjects, wrapperObject].map((object) => ({
            key: object.key,
            integritySha256: object.integritySha256,
            bytes: Buffer.byteLength(object.body, 'utf8'),
        })),
    });
    const integrityHash = sha256Integrity(integrityBody);
    const integrityObject = Object.freeze({
        key: `${prefix}/integrity.${digestSuffix(integrityHash)}.json`,
        body: integrityBody,
        integritySha256: integrityHash,
        cacheControl: 'public, max-age=31536000, immutable',
        contentType: 'application/json',
    });
    const parsedManifest = ActiveManifestSchema.parse({
        schemaVersion: wrappers.schemaVersion,
        contentVersion: wrappers.contentVersion,
        locale: wrappers.locale,
        publishedAt: input.publishedAt,
        wrapperBundleKey: wrapperObject.key,
        wrapperBundleIntegritySha256: wrapperObject.integritySha256,
        integrityManifestKey: integrityObject.key,
        integrityManifestSha256: integrityObject.integritySha256,
        exhibits: exhibits.map((bundle, index) => {
            const object = exhibitObjects[index];
            if (object === undefined) {
                throw new PublicationOutputError('Missing exhibit publication object');
            }
            return {
                exhibitId: bundle.exhibitId,
                animalId: bundle.animalId,
                opaqueExhibitCode: bundle.opaqueExhibitCode,
                bundleKey: object.key,
                bundleIntegritySha256: object.integritySha256,
                status: bundle.status,
                effectiveAt: bundle.effectiveAt,
            };
        }),
    });
    const activeManifest = deepFreeze(parsedManifest);
    const activeManifestBody = canonicalJson(activeManifest);
    const activeManifestObject = Object.freeze({
        key: `companion-chat/manifests/${wrappers.locale}/active.json`,
        body: activeManifestBody,
        integritySha256: sha256Integrity(activeManifestBody),
        cacheControl: 'no-store, max-age=0',
        contentType: 'application/json',
    });
    return deepFreeze({
        immutableObjects: [...exhibitObjects, wrapperObject, integrityObject],
        activeManifestObject,
        activeManifest,
        invalidation: {
            paths: [`/${activeManifestObject.key}`],
            reason: 'ACTIVE_MANIFEST_UPDATED',
            contentVersion: wrappers.contentVersion,
        },
    });
}
//# sourceMappingURL=publication-output.js.map