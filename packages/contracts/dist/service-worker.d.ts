export declare const COMPANION_CHAT_CACHE_PREFIX = "companion-chat-content";
export interface CacheResource {
    readonly url: string;
    readonly expectedIntegritySha256?: `sha256:${string}`;
    /** Present only for the exact active-manifest response used to derive the plan. */
    readonly snapshotResponse?: CacheableResponse;
}
export interface VersionedCachePlan {
    readonly cacheName: string;
    readonly resources: readonly CacheResource[];
    readonly urls: readonly string[];
    readonly contentVersion: string;
    readonly locale: 'en';
}
export interface CacheableResponse {
    readonly ok: boolean;
    readonly status: number;
    clone(): CacheableResponse;
    arrayBuffer(): Promise<ArrayBuffer>;
}
export interface VersionedCache {
    put(url: string, response: CacheableResponse): Promise<void>;
}
export interface VersionedCacheStorage {
    open(cacheName: string): Promise<VersionedCache>;
    keys(): Promise<string[]>;
    delete(cacheName: string): Promise<boolean>;
    /** Replaces target from a complete staging cache; an existing target survives failures. */
    replaceFrom(stagingCacheName: string, targetCacheName: string): Promise<void>;
}
export type CacheFetcher = (url: string) => Promise<CacheableResponse>;
export declare class ServiceWorkerCacheError extends Error {
    constructor(message: string);
}
/**
 * Builds the exact post-online-entry cache set from one active-manifest
 * response snapshot. The mutable pointer is never fetched a second time.
 */
export declare function createVersionedCachePlan(input: {
    readonly appShellUrls: readonly string[];
    readonly activeManifestSnapshot: {
        readonly url: string;
        readonly body: string;
        readonly integritySha256: `sha256:${string}`;
        readonly response: CacheableResponse;
    };
    readonly contentBaseUrl: string;
}): VersionedCachePlan;
/** Populates and verifies a staging cache before replacing the current version. */
export declare function populateVersionedCache(input: {
    readonly plan: VersionedCachePlan;
    readonly cacheStorage: VersionedCacheStorage;
    readonly fetcher: CacheFetcher;
    readonly stagingNonce?: () => string;
}): Promise<void>;
export declare function evictObsoleteCompanionChatCaches(cacheStorage: VersionedCacheStorage, currentCacheName: string): Promise<readonly string[]>;
/** Online-entry lifecycle: verify/promote the new version, then evict old versions. */
export declare function refreshCompanionChatCache(input: {
    readonly plan: VersionedCachePlan;
    readonly cacheStorage: VersionedCacheStorage;
    readonly fetcher: CacheFetcher;
    readonly stagingNonce?: () => string;
}): Promise<{
    readonly evictedCacheNames: readonly string[];
}>;
//# sourceMappingURL=service-worker.d.ts.map