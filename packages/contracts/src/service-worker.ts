import { ActiveManifestSchema, type ActiveManifest } from './routing-policy.js';

export const COMPANION_CHAT_CACHE_PREFIX = 'companion-chat-content';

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

export class ServiceWorkerCacheError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServiceWorkerCacheError';
  }
}

function absoluteUrl(path: string, baseUrl: string): string {
  return new URL(path, baseUrl).href;
}

function resourceKey(resource: CacheResource): string {
  return `${resource.url}\u0000${resource.expectedIntegritySha256 ?? ''}`;
}

async function responseIntegrity(response: CacheableResponse): Promise<`sha256:${string}`> {
  const bytes = await response.clone().arrayBuffer();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `sha256:${hex}`;
}

/**
 * Builds the exact post-online-entry cache set from one active-manifest
 * response snapshot. The mutable pointer is never fetched a second time.
 */
export function createVersionedCachePlan(input: {
  readonly appShellUrls: readonly string[];
  readonly activeManifestSnapshot: {
    readonly url: string;
    readonly body: string;
    readonly integritySha256: `sha256:${string}`;
    readonly response: CacheableResponse;
  };
  readonly contentBaseUrl: string;
}): VersionedCachePlan {
  let decoded: unknown;
  try {
    decoded = JSON.parse(input.activeManifestSnapshot.body) as unknown;
  } catch {
    throw new ServiceWorkerCacheError('Active manifest snapshot is not valid JSON');
  }
  const manifest: ActiveManifest = ActiveManifestSchema.parse(decoded);
  const resources: CacheResource[] = [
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
      expectedIntegritySha256: manifest.wrapperBundleIntegritySha256 as `sha256:${string}`,
    },
    ...manifest.exhibits
      .filter((entry) => entry.status === 'APPROVED')
      .map((entry) => ({
        url: absoluteUrl(entry.bundleKey, input.contentBaseUrl),
        expectedIntegritySha256: entry.bundleIntegritySha256 as `sha256:${string}`,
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
export async function populateVersionedCache(input: {
  readonly plan: VersionedCachePlan;
  readonly cacheStorage: VersionedCacheStorage;
  readonly fetcher: CacheFetcher;
  readonly stagingNonce?: () => string;
}): Promise<void> {
  const nonce = (input.stagingNonce ?? (() => globalThis.crypto.randomUUID()))();
  const stagingCacheName = `${input.plan.cacheName}-staging-${nonce}`;
  await input.cacheStorage.delete(stagingCacheName);
  const cache = await input.cacheStorage.open(stagingCacheName);
  try {
    for (const resource of input.plan.resources) {
      const response = resource.snapshotResponse?.clone() ?? await input.fetcher(resource.url);
      if (!response.ok) {
        throw new ServiceWorkerCacheError(
          `Required cache resource failed with status ${response.status}: ${resource.url}`,
        );
      }
      if (
        resource.expectedIntegritySha256 !== undefined &&
        (await responseIntegrity(response)) !== resource.expectedIntegritySha256
      ) {
        throw new ServiceWorkerCacheError(
          `Required cache resource failed integrity validation: ${resource.url}`,
        );
      }
      await cache.put(resource.url, response.clone());
    }
    await input.cacheStorage.replaceFrom(stagingCacheName, input.plan.cacheName);
  } catch (error) {
    await input.cacheStorage.delete(stagingCacheName);
    throw error;
  }
}

export async function evictObsoleteCompanionChatCaches(
  cacheStorage: VersionedCacheStorage,
  currentCacheName: string,
): Promise<readonly string[]> {
  const deleted: string[] = [];
  for (const cacheName of await cacheStorage.keys()) {
    if (
      cacheName.startsWith(`${COMPANION_CHAT_CACHE_PREFIX}-`) &&
      !cacheName.includes('-staging-') &&
      cacheName !== currentCacheName &&
      (await cacheStorage.delete(cacheName))
    ) {
      deleted.push(cacheName);
    }
  }
  return Object.freeze(deleted);
}

/** Online-entry lifecycle: verify/promote the new version, then evict old versions. */
export async function refreshCompanionChatCache(input: {
  readonly plan: VersionedCachePlan;
  readonly cacheStorage: VersionedCacheStorage;
  readonly fetcher: CacheFetcher;
  readonly stagingNonce?: () => string;
}): Promise<{ readonly evictedCacheNames: readonly string[] }> {
  await populateVersionedCache(input);
  const evictedCacheNames = await evictObsoleteCompanionChatCaches(
    input.cacheStorage,
    input.plan.cacheName,
  );
  return Object.freeze({ evictedCacheNames });
}
