import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BedrockAdapterError,
  BedrockRerankingAdapter,
  CircuitBreaker,
  InstagramOAuthAdapter,
  PublicationOutputError,
  SAFE_EXHIBIT_ROUTE_ERROR,
  canonicalJson,
  createAnonymousSession,
  createPublicationOutput,
  createVersionedCachePlan,
  rankDeterministically,
  rankWithCircuitBreaker,
  refreshCompanionChatCache,
  resolveExhibitRoute,
  sha256Integrity,
  syntheticPilotExhibits,
  syntheticPilotWrapperBundle,
  validateCuratorPublication,
  type AnonymousSession,
  type BedrockCandidate,
  type CacheableResponse,
  type ExhibitBundleRepository,
  type ExhibitContentBundle,
  type ExhibitVisitRepository,
  type InstagramOAuthProvider,
  type OAuthCallbackProofVerifier,
  type PublicationOutput,
  type ServerTokenVault,
  type VersionedCache,
  type VersionedCacheStorage,
} from '../src/index.js';

const SESSION_ID = '018f0f4e-7b32-7cc0-8000-000000000099';
const NOW = new Date('2026-01-16T12:00:00Z');

function sessionAt(now = NOW): AnonymousSession {
  return createAnonymousSession(
    { now: () => new Date(now) },
    { generate: () => SESSION_ID },
  );
}

function validatedPublication() {
  const validation = validateCuratorPublication(
    syntheticPilotExhibits,
    syntheticPilotWrapperBundle,
    {
      supportedSchemaVersion: syntheticPilotWrapperBundle.schemaVersion,
      expectedContentVersion: syntheticPilotWrapperBundle.contentVersion,
      expectedLocale: 'en',
      traitMappings: { hasMapping: () => true },
      technicalLanguageValidator: () => true,
    },
  );
  assert.equal(validation.valid, true);
  if (!validation.valid) throw new Error('Synthetic publication validation failed');
  return validation;
}

function publication(): PublicationOutput {
  return createPublicationOutput({
    validation: validatedPublication(),
    publishedAt: '2026-01-15T10:00:00Z',
  });
}

class MemoryVisits implements ExhibitVisitRepository {
  readonly visits = new Set<string>();
  async recordOnce(input: {
    sessionId: string;
    exhibitId: string;
    expiresAt: string;
  }): Promise<boolean> {
    const key = `${input.sessionId}:${input.exhibitId}`;
    if (this.visits.has(key)) return false;
    this.visits.add(key);
    return true;
  }
}

class MemoryBundles implements ExhibitBundleRepository {
  loads = 0;
  constructor(private readonly values: ReadonlyMap<string, { readonly body: string }>) {}
  async load(key: string): Promise<{ readonly body: string } | undefined> {
    this.loads += 1;
    return this.values.get(key);
  }
}

function bundleRepository(output: PublicationOutput): MemoryBundles {
  return new MemoryBundles(
    new Map(
      output.activeManifest.exhibits.map((entry) => {
        const object = output.immutableObjects.find((candidate) => candidate.key === entry.bundleKey);
        assert.ok(object);
        return [entry.bundleKey, { body: object.body }];
      }),
    ),
  );
}

describe('Wave 2 route policy', () => {
  it('accepts only the exact approved route and records a revisit once', async () => {
    const output = publication();
    const visits = new MemoryVisits();
    const bundles = bundleRepository(output);
    const code = output.activeManifest.exhibits[0]!.opaqueExhibitCode;
    const input = {
      opaqueExhibitCode: code,
      activeManifest: output.activeManifest,
      session: sessionAt(),
      now: () => NOW,
      bundleRepository: bundles,
      visitRepository: visits,
    };
    const first = await resolveExhibitRoute(input);
    const revisit = await resolveExhibitRoute(input);
    assert.equal(first.accepted, true);
    assert.equal(revisit.accepted, true);
    if (first.accepted && revisit.accepted) {
      assert.equal(first.firstVisit, true);
      assert.equal(revisit.firstVisit, false);
      assert.equal(first.bundle.exhibitId, output.activeManifest.exhibits[0]!.exhibitId);
    }
    assert.equal(visits.visits.size, 1);
  });

  it('rejects unknown and retired routes before bundle loading without substitution', async () => {
    const output = publication();
    const visits = new MemoryVisits();
    const bundles = bundleRepository(output);
    const base = {
      session: sessionAt(),
      now: () => NOW,
      bundleRepository: bundles,
      visitRepository: visits,
    };
    const unknown = await resolveExhibitRoute({
      ...base,
      activeManifest: output.activeManifest,
      opaqueExhibitCode: 'unknown_code_1234',
    });
    assert.deepEqual(unknown, {
      accepted: false,
      reason: 'UNKNOWN_EXHIBIT',
      safeMessage: SAFE_EXHIBIT_ROUTE_ERROR,
    });
    const retiredManifest = {
      ...output.activeManifest,
      exhibits: output.activeManifest.exhibits.map((entry, index) =>
        index === 0 ? { ...entry, status: 'RETIRED' as const } : entry,
      ),
    };
    const retired = await resolveExhibitRoute({
      ...base,
      activeManifest: retiredManifest,
      opaqueExhibitCode: retiredManifest.exhibits[0]!.opaqueExhibitCode,
    });
    assert.equal(retired.accepted, false);
    if (!retired.accepted) assert.equal(retired.reason, 'RETIRED_EXHIBIT');
    assert.equal(bundles.loads, 0);
    assert.equal(visits.visits.size, 0);
  });

  it('rejects unauthenticated bytes and authenticated cross-version content', async () => {
    const output = publication();
    const entry = output.activeManifest.exhibits[0]!;
    const visits = new MemoryVisits();
    const original = output.immutableObjects.find((object) => object.key === entry.bundleKey)!;
    const tampered = await resolveExhibitRoute({
      opaqueExhibitCode: entry.opaqueExhibitCode,
      activeManifest: output.activeManifest,
      session: sessionAt(),
      now: () => NOW,
      bundleRepository: new MemoryBundles(new Map([[entry.bundleKey, { body: `${original.body} ` }]])),
      visitRepository: visits,
    });
    assert.equal(tampered.accepted, false);
    if (!tampered.accepted) assert.equal(tampered.reason, 'CONTENT_UNAVAILABLE');

    const crossVersionBody = canonicalJson({
      ...syntheticPilotExhibits[0]!,
      contentVersion: 'other-immutable-version',
    });
    const crossVersionManifest = {
      ...output.activeManifest,
      exhibits: output.activeManifest.exhibits.map((candidate, index) =>
        index === 0
          ? { ...candidate, bundleIntegritySha256: sha256Integrity(crossVersionBody) }
          : candidate,
      ),
    };
    const crossVersion = await resolveExhibitRoute({
      opaqueExhibitCode: entry.opaqueExhibitCode,
      activeManifest: crossVersionManifest,
      session: sessionAt(),
      now: () => NOW,
      bundleRepository: new MemoryBundles(new Map([[entry.bundleKey, { body: crossVersionBody }]])),
      visitRepository: visits,
    });
    assert.equal(crossVersion.accepted, false);
    if (!crossVersion.accepted) assert.equal(crossVersion.reason, 'CROSS_VERSION_CONTENT');
    assert.equal(visits.visits.size, 0);
  });
});

describe('Wave 2 immutable publication output', () => {
  it('creates deterministic content-addressed output and a deeply frozen active pointer', () => {
    const first = publication();
    const second = publication();
    assert.deepEqual(first, second);
    assert.equal(first.immutableObjects.length, syntheticPilotExhibits.length + 2);
    assert.equal(first.activeManifestObject.cacheControl, 'no-store, max-age=0');
    assert.deepEqual(first.invalidation.paths, ['/companion-chat/manifests/en/active.json']);
    assert.equal(Object.isFrozen(first.activeManifest.exhibits), true);
    assert.equal(Object.isFrozen(first.activeManifest.exhibits[0]), true);
    for (const object of first.immutableObjects) {
      assert.match(object.integritySha256, /^sha256:[a-f0-9]{64}$/);
      assert.equal(object.cacheControl.includes('immutable'), true);
    }
  });

  it('rejects structurally forged validation results', () => {
    assert.throws(
      () => createPublicationOutput({
        validation: {
          valid: true,
          exhibits: syntheticPilotExhibits,
          wrappers: syntheticPilotWrapperBundle,
        } as never,
        publishedAt: '2026-01-15T10:00:00Z',
      }),
      PublicationOutputError,
    );
  });
});

const validProofs: OAuthCallbackProofVerifier = {
  consume: async (input) =>
    input.state === 'session-bound-state'
      ? { valid: true, pkceVerifier: 'v'.repeat(64) }
      : { valid: false },
};

describe('Wave 2 Instagram capability and OAuth adapter', () => {
  it('uses bound callback proof and stores minimum-scope tokens server-side only', async () => {
    const stored: Parameters<ServerTokenVault['storeIfActive']>[0][] = [];
    const vault: ServerTokenVault = {
      storeIfActive: async (value) => {
        stored.push(value);
        return Date.parse(value.serverNow) < Date.parse(value.sessionExpiresAt);
      },
    };
    const provider: InstagramOAuthProvider = {
      checkEligibility: async () => ({ eligible: true }),
      exchange: async (input) => ({
        accessToken: 'server-secret-token',
        providerSubject: 'provider-user-123',
        grantedScopes: input.scopes,
        providerExpiresAt: '2026-02-01T00:00:00Z',
      }),
    };
    const adapter = new InstagramOAuthAdapter(
      { enabled: true, approvedScopes: ['instagram_basic'] },
      provider,
      validProofs,
      vault,
      Buffer.alloc(32, 9),
      { now: () => NOW },
    );
    const outcome = await adapter.complete({
      session: sessionAt(),
      authorizationCode: 'one-time-code',
      state: 'session-bound-state',
      redirectUri: 'https://park.invalid/oauth/callback',
    });
    assert.equal(outcome.linked, true);
    assert.equal(JSON.stringify(outcome).includes('server-secret-token'), false);
    assert.equal(stored.length, 1);
    assert.equal(stored[0]!.accessToken, 'server-secret-token');
    assert.equal(stored[0]!.deleteAt, sessionAt().expiresAt);
  });

  it('preserves the guest session for invalid callbacks, scope mismatch, and expiry races', async () => {
    let now = new Date(NOW);
    let expireDuringExchange = false;
    const session = sessionAt();
    const provider: InstagramOAuthProvider = {
      checkEligibility: async () => ({ eligible: true }),
      exchange: async () => {
        if (expireDuringExchange) now = new Date(session.expiresAt);
        return {
          accessToken: 'token',
          providerSubject: 'subject',
          grantedScopes: ['instagram_basic', 'extra_scope'],
          providerExpiresAt: '2026-01-17T00:00:00Z',
        };
      },
    };
    const stored: unknown[] = [];
    const adapter = new InstagramOAuthAdapter(
      { enabled: true, approvedScopes: ['instagram_basic'] },
      provider,
      validProofs,
      { storeIfActive: async (value) => (stored.push(value), true) },
      Buffer.alloc(32, 3),
      { now: () => new Date(now) },
    );
    const invalidProof = await adapter.complete({
      session,
      authorizationCode: 'code',
      state: 'wrong-state',
      redirectUri: 'https://park.invalid/cb',
    });
    assert.equal(invalidProof.linked, false);
    const scopeMismatch = await adapter.complete({
      session,
      authorizationCode: 'code',
      state: 'session-bound-state',
      redirectUri: 'https://park.invalid/cb',
    });
    assert.equal(scopeMismatch.linked, false);
    if (!scopeMismatch.linked) assert.equal(scopeMismatch.reason, 'SCOPE_MISMATCH');

    provider.exchange = async () => {
      expireDuringExchange = true;
      now = new Date(session.expiresAt);
      return {
        accessToken: 'token',
        providerSubject: 'subject',
        grantedScopes: ['instagram_basic'],
        providerExpiresAt: '2026-01-19T00:00:00Z',
      };
    };
    now = new Date(NOW);
    const expired = await adapter.complete({
      session,
      authorizationCode: 'code',
      state: 'session-bound-state',
      redirectUri: 'https://park.invalid/cb',
    });
    assert.equal(expired.linked, false);
    if (!expired.linked) assert.equal(expired.reason, 'SESSION_EXPIRED');
    assert.equal(stored.length, 0);
  });
});

function bedrockCandidate(bundle: ExhibitContentBundle): BedrockCandidate {
  const fact = bundle.facts[0]!;
  return {
    factId: fact.factId,
    exhibitId: bundle.exhibitId,
    contentVersion: bundle.contentVersion,
    locale: bundle.locale,
    status: fact.status,
    topics: fact.topics,
    intents: fact.intents,
  };
}

describe('Wave 2 Bedrock structured output adapter', () => {
  const candidate = bedrockCandidate(syntheticPilotExhibits[0]!);
  const request = {
    normalizedQuestion: 'where does it rest',
    exhibitId: candidate.exhibitId,
    contentVersion: candidate.contentVersion,
    locale: 'en' as const,
    candidates: [candidate],
  };

  it('accepts only allowlisted labels and supplied candidate IDs', async () => {
    const adapter = new BedrockRerankingAdapter({
      invokeStructured: async () => ({
        safetyLabel: 'SAFE',
        intentLabel: 'ANIMAL_FACT',
        candidateIds: [candidate.factId],
      }),
    });
    assert.deepEqual((await adapter.rerank(request)).candidateIds, [candidate.factId]);
  });

  it('rejects prose, invented intent labels, and IDs outside the supplied scope', async () => {
    for (const output of [
      { safetyLabel: 'SAFE', intentLabel: 'ANIMAL_FACT', candidateIds: [candidate.factId], prose: 'invented answer' },
      { safetyLabel: 'SAFE', intentLabel: 'Here is a long free-form answer', candidateIds: [candidate.factId] },
      { safetyLabel: 'SAFE', intentLabel: 'ANIMAL_FACT', candidateIds: ['fact.synthetic.other.v1'] },
    ]) {
      const adapter = new BedrockRerankingAdapter({ invokeStructured: async () => output });
      await assert.rejects(adapter.rerank(request), BedrockAdapterError);
    }
  });
});

describe('Wave 2 circuit breaker and deterministic curated fallback', () => {
  const request = {
    exhibitId: 'exhibit.one.v1',
    contentVersion: 'pilot-1',
    locale: 'en' as const,
    candidates: [
      { factId: 'fact.unapproved.v1', exhibitId: 'exhibit.one.v1', contentVersion: 'pilot-1', locale: 'en' as const, status: 'DRAFT' as const, score: 0.99 },
      { factId: 'fact.approved.v1', exhibitId: 'exhibit.one.v1', contentVersion: 'pilot-1', locale: 'en' as const, status: 'APPROVED' as const, score: 0.81 },
      { factId: 'fact.wrong.v1', exhibitId: 'exhibit.two.v1', contentVersion: 'pilot-1', locale: 'en' as const, status: 'APPROVED' as const, score: 0.95 },
    ],
    directThreshold: 0.78,
    closestThreshold: 0.55,
  };

  it('opens on failure, bypasses model calls, and ignores unapproved/wrong-scope facts', async () => {
    let calls = 0;
    const circuit = new CircuitBreaker({ failureThreshold: 1, resetAfterMs: 60_000 });
    const invoke = async () => {
      calls += 1;
      throw new Error('throttled');
    };
    const first = await rankWithCircuitBreaker(request, circuit, invoke);
    const second = await rankWithCircuitBreaker(request, circuit, invoke);
    assert.deepEqual(first, { mode: 'DIRECT', candidateId: 'fact.approved.v1', score: 0.81, source: 'DETERMINISTIC' });
    assert.deepEqual(second, first);
    assert.equal(calls, 1);
    assert.equal(circuit.state(), 'OPEN');
  });

  it('does not let a stale concurrent success close a tripped circuit', () => {
    const circuit = new CircuitBreaker({ failureThreshold: 1, resetAfterMs: 60_000 });
    const older = circuit.admit();
    const newer = circuit.admit();
    assert.ok(older);
    assert.ok(newer);
    circuit.recordFailure(newer);
    circuit.recordSuccess(older);
    assert.equal(circuit.state(), 'OPEN');
  });

  it('returns verified-unavailable below the closest threshold', () => {
    assert.deepEqual(
      rankDeterministically({ ...request, candidates: [{ ...request.candidates[1]!, score: 0.2 }] }),
      { mode: 'UNAVAILABLE', source: 'VERIFIED_UNAVAILABLE' },
    );
  });
});

function responseFromBody(body: string, ok = true, status = ok ? 200 : 503): CacheableResponse {
  return {
    ok,
    status,
    clone() {
      return responseFromBody(body, ok, status);
    },
    async arrayBuffer() {
      return new TextEncoder().encode(body).buffer as ArrayBuffer;
    },
  };
}

class MemoryCacheStorage implements VersionedCacheStorage {
  readonly caches = new Map<string, Map<string, CacheableResponse>>();
  async open(cacheName: string): Promise<VersionedCache> {
    let values = this.caches.get(cacheName);
    if (values === undefined) {
      values = new Map();
      this.caches.set(cacheName, values);
    }
    return { put: async (url, response) => void values!.set(url, response) };
  }
  async keys(): Promise<string[]> {
    return [...this.caches.keys()];
  }
  async delete(cacheName: string): Promise<boolean> {
    return this.caches.delete(cacheName);
  }
  async replaceFrom(staging: string, target: string): Promise<void> {
    const values = this.caches.get(staging);
    if (values === undefined) throw new Error('Missing staging cache');
    this.caches.set(target, new Map(values));
    this.caches.delete(staging);
  }
}

function cachePlan(output: PublicationOutput) {
  return createVersionedCachePlan({
    appShellUrls: ['/', '/assets/app.js'],
    activeManifestSnapshot: {
      url: '/companion-chat/manifests/en/active.json',
      body: output.activeManifestObject.body,
      integritySha256: output.activeManifestObject.integritySha256,
      response: responseFromBody(output.activeManifestObject.body),
    },
    contentBaseUrl: 'https://park.invalid/',
  });
}

function publicationFetcher(output: PublicationOutput) {
  const byUrl = new Map(
    output.immutableObjects.map((object) => [
      new URL(object.key, 'https://park.invalid/').href,
      responseFromBody(object.body),
    ]),
  );
  return async (url: string) => byUrl.get(url) ?? responseFromBody('app-shell');
}

describe('Wave 2 versioned service-worker cache', () => {
  it('caches one manifest snapshot plus verified bundles/wrappers before evicting old versions', async () => {
    const output = publication();
    const plan = cachePlan(output);
    const storage = new MemoryCacheStorage();
    storage.caches.set('companion-chat-content-old-version-en', new Map());
    storage.caches.set('unrelated-cache', new Map());
    const result = await refreshCompanionChatCache({
      plan,
      cacheStorage: storage,
      fetcher: publicationFetcher(output),
      stagingNonce: () => 'test',
    });
    assert.equal(storage.caches.get(plan.cacheName)?.size, plan.urls.length);
    assert.deepEqual(result.evictedCacheNames, ['companion-chat-content-old-version-en']);
    assert.equal(storage.caches.has('unrelated-cache'), true);
  });

  it('rejects bad immutable bytes and preserves an existing same-version cache', async () => {
    const output = publication();
    const plan = cachePlan(output);
    const storage = new MemoryCacheStorage();
    const existing = new Map<string, CacheableResponse>([['existing', responseFromBody('good')]]);
    storage.caches.set(plan.cacheName, existing);
    const wrapperUrl = new URL(output.activeManifest.wrapperBundleKey, 'https://park.invalid/').href;
    const fetcher = publicationFetcher(output);
    await assert.rejects(
      refreshCompanionChatCache({
        plan,
        cacheStorage: storage,
        fetcher: async (url) => url === wrapperUrl ? responseFromBody('tampered') : fetcher(url),
        stagingNonce: () => 'failed',
      }),
    );
    assert.equal(storage.caches.get(plan.cacheName), existing);
    assert.equal(storage.caches.has(`${plan.cacheName}-staging-failed`), false);
  });
});
