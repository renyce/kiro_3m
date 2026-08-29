import { ActiveManifestSchema } from './routing-policy.js';
export const COMPANION_CHAT_CACHE_PREFIX = 'companion-chat-content';
export class ServiceWorkerCacheError extends Error {
    constructor(message) {
        super(message);
        this.name = 'ServiceWorkerCacheError';
    }
}
function absoluteUrl(path, baseUrl) {
    return new URL(path, baseUrl).href;
}
function resourceKey(resource) {
    return `${resource.url}\u0000${resource.expectedIntegritySha256 ?? ''}`;
}
async function responseIntegrity(response) {
    const bytes = await response.clone().arrayBuffer();
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `sha256:${hex}`;
}
/**
 * Builds the exact post-online-entry cache set from one active-manifest
 * response snapshot. The mutable pointer is never fetched a second time.
 */
export function createVersionedCachePlan(input) {
    let decoded;
    try {
        decoded = JSON.parse(input.activeManifestSnapshot.body);
    }
    catch {
        throw new ServiceWorkerCacheError('Active manifest snapshot is not valid JSON');
    }
    const manifest = ActiveManifestSchema.parse(decoded);
    const resources = [
        ...input.appShellUrls.map((url) => ({
            url: absoluteUrl(url, input.contentBaseUrl),
        })),
        {
            url: absoluteUrl(input.activeManifestSnapshot.url, input.contentBaseUrl),
            expectedIntegritySha256: input.activeManifestSnapshot.integritySha256,
            snapshotResponse: input.activeManifestSnapshot.response.clone(),
        },
        {
            url: absoluteUrl(manifest.wrapperBundleKey, input.contentBaseUrl),
            expectedIntegritySha256: manifest.wrapperBundleIntegritySha256,
        },
        ...manifest.exhibits
            .filter((entry) => entry.status === 'APPROVED')
            .map((entry) => ({
            url: absoluteUrl(entry.bundleKey, input.contentBaseUrl),
            expectedIntegritySha256: entry.bundleIntegritySha256,
        })),
    ];
    const deduplicated = [
        ...new Map(resources.map((resource) => [resourceKey(resource), resource])).values(),
    ];
    return Object.freeze({
        cacheName: `${COMPANION_CHAT_CACHE_PREFIX}-${manifest.schemaVersion}-${manifest.contentVersion}-${manifest.locale}`,
        resources: Object.freeze(deduplicated.map((resource) => Object.freeze(resource))),
        urls: Object.freeze(deduplicated.map((resource) => resource.url)),
        contentVersion: manifest.contentVersion,
        locale: manifest.locale,
    });
}
/** Populates and verifies a staging cache before replacing the current version. */
export async function populateVersionedCache(input) {
    const nonce = (input.stagingNonce ?? (() => globalThis.crypto.randomUUID()))();
    const stagingCacheName = `${input.plan.cacheName}-staging-${nonce}`;
    await input.cacheStorage.delete(stagingCacheName);
    const cache = await input.cacheStorage.open(stagingCacheName);
    try {
        for (const resource of input.plan.resources) {
            const response = resource.snapshotResponse?.clone() ?? await input.fetcher(resource.url);
            if (!response.ok) {
                throw new ServiceWorkerCacheError(`Required cache resource failed with status ${response.status}: ${resource.url}`);
            }
            if (resource.expectedIntegritySha256 !== undefined &&
                (await responseIntegrity(response)) !== resource.expectedIntegritySha256) {
                throw new ServiceWorkerCacheError(`Required cache resource failed integrity validation: ${resource.url}`);
            }
            await cache.put(resource.url, response.clone());
        }
        await input.cacheStorage.replaceFrom(stagingCacheName, input.plan.cacheName);
    }
    catch (error) {
        await input.cacheStorage.delete(stagingCacheName);
        throw error;
    }
}
export async function evictObsoleteCompanionChatCaches(cacheStorage, currentCacheName) {
    const deleted = [];
    for (const cacheName of await cacheStorage.keys()) {
        if (cacheName.startsWith(`${COMPANION_CHAT_CACHE_PREFIX}-`) &&
            !cacheName.includes('-staging-') &&
            cacheName !== currentCacheName &&
            (await cacheStorage.delete(cacheName))) {
            deleted.push(cacheName);
        }
    }
    return Object.freeze(deleted);
}
/** Online-entry lifecycle: verify/promote the new version, then evict old versions. */
export async function refreshCompanionChatCache(input) {
    await populateVersionedCache(input);
    const evictedCacheNames = await evictObsoleteCompanionChatCaches(input.cacheStorage, input.plan.cacheName);
    return Object.freeze({ evictedCacheNames });
}
//# sourceMappingURL=service-worker.js.map