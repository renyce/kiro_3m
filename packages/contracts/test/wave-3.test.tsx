import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  ActiveBrowserSessionService,
  AnonymousSessionService,
  BedrockRerankingAdapter,
  ChatOrchestrationError,
  CircuitBreaker,
  DeterministicChatOrchestrator,
  EntryRecoveryNotice,
  ExhibitExperience,
  FirstLoadOfflineState,
  InstagramOAuthAdapter,
  InstagramSessionLinkService,
  OpaqueExhibitCodeResolver,
  SessionEntryRecoveryService,
  SessionExpiredError,
  SessionExpiryMiddleware,
  SessionLinkRecoveryError,
  canonicalJson,
  enforceCuratedResponseProvenance,
  resolveExhibitRouteLoadState,
  sha256Integrity,
  syntheticPilotWrapperBundle,
  syntheticRiverGliderExhibit,
  type ActiveExhibitManifest,
  type AnonymousSession,
  type AnonymousSessionRepository,
  type BrowserSessionLocatorStore,
  type ChatContentRepository,
  type CuratedChatResponse,
  type LinkableSessionSnapshot,
  type RecoverableBrowserSessionStore,
  type SessionId,
  type SessionLinkTransactionRepository,
} from '../src/index.js';

const NOW = new Date('2026-01-16T12:00:00Z');
const SIGNING_KEY = 'wave-3-session-signing-key-is-at-least-32-bytes';

class MemorySessions implements AnonymousSessionRepository {
  readonly values = new Map<SessionId, AnonymousSession>();
  async create(session: AnonymousSession): Promise<void> {
    this.values.set(session.sessionId, session);
  }
  async getById(sessionId: SessionId): Promise<AnonymousSession | undefined> {
    return this.values.get(sessionId);
  }
}

function sessionHarness(
  sessionId = '018f0f4e-7b32-7cc0-8000-000000000301' as SessionId,
  now: () => Date = () => new Date(NOW),
) {
  const repository = new MemorySessions();
  const sessions = new AnonymousSessionService(
    repository,
    SIGNING_KEY,
    { now },
    { generate: () => sessionId },
  );
  return { repository, sessions };
}

function successfulOAuth(sessionNow = NOW) {
  const storedTokens: string[] = [];
  const adapter = new InstagramOAuthAdapter(
    { enabled: true, approvedScopes: ['instagram_business_basic'] },
    {
      checkEligibility: async () => ({ eligible: true }),
      exchange: async (input) => ({
        accessToken: 'server-only-token',
        providerSubject: 'provider-subject-1',
        grantedScopes: input.scopes,
        providerExpiresAt: '2026-01-20T12:00:00.000Z',
      }),
    },
    {
      consume: async () => ({ valid: true, pkceVerifier: 'p'.repeat(64) }),
    },
    {
      storeIfActive: async (input) => {
        storedTokens.push(input.providerSubjectSurrogate);
        return true;
      },
    },
    'wave-3-provider-subject-hmac-key-is-long-enough',
    { now: () => new Date(sessionNow) },
  );
  return { adapter, storedTokens };
}

function snapshot(
  session: AnonymousSession,
  instagram?: LinkableSessionSnapshot['instagram'],
): LinkableSessionSnapshot {
  return {
    session,
    consent: {
      sessionId: session.sessionId,
      state: 'GRANTED',
      disclosureLocaleKey: 'consent.profile.signalDisclosure',
      disclosureVersion: 'wave-3-v1',
      disclosedAt: '2026-01-16T12:00:00.000Z',
      decidedAt: '2026-01-16T12:00:00.000Z',
    },
    visits: Object.freeze(['exhibit.synthetic.river-glider.v1']),
    answers: Object.freeze([{
      exhibitId: 'exhibit.synthetic.river-glider.v1',
      questionId: 'question.synthetic.river-glider.resting-place.v1',
      optionId: 'option.synthetic.river-glider.quiet-water.v1',
      traitMappingVersion: 'synthetic-traits-2026-01',
    }]),
    trail: Object.freeze(['map', 'river-glider']),
    ...(instagram === undefined ? {} : { instagram }),
  };
}

describe('Wave 3 active session reuse and Instagram linking', () => {
  it('reuses the signed locator in the same browser storage context', async () => {
    const { sessions, repository } = sessionHarness();
    let locator: string | undefined;
    const store: BrowserSessionLocatorStore = {
      read: async () => locator,
      write: async (value) => { locator = value; },
    };
    const active = new ActiveBrowserSessionService(sessions, store);

    const first = await active.resolve();
    const second = await active.resolve();

    assert.equal(first.resumed, false);
    assert.equal(second.resumed, true);
    assert.equal(second.session.sessionId, first.session.sessionId);
    assert.equal(repository.values.size, 1);
  });

  it('reuses a pending session after a transient locator write failure', async () => {
    const { sessions, repository } = sessionHarness(
      '018f0f4e-7b32-7cc0-8000-000000000307' as SessionId,
    );
    let locator: string | undefined;
    let writes = 0;
    const active = new ActiveBrowserSessionService(sessions, {
      read: async () => locator,
      write: async (value) => {
        writes += 1;
        if (writes === 1) throw new Error('temporary storage failure');
        locator = value;
      },
    });

    await assert.rejects(active.resolve(), /temporary storage failure/);
    const recovered = await active.resolve();
    assert.equal(recovered.session, [...repository.values.values()][0]);
    assert.equal(repository.values.size, 1);
    assert.equal(writes, 2);
  });

  it('atomically links the same session while preserving consent and profile state', async () => {
    const { sessions } = sessionHarness();
    const access = await sessions.resumeOrCreate();
    const { adapter } = successfulOAuth();
    let transactionInputSessionId: string | undefined;
    const transactions: SessionLinkTransactionRepository = {
      linkInstagramAtomically: async (input) => {
        transactionInputSessionId = input.session.sessionId;
        const before = snapshot(input.session);
        return {
          committed: true,
          transaction: {
            transactionId: 'transaction-1',
            before,
            after: snapshot(input.session, {
              provider: 'INSTAGRAM',
              providerSubjectSurrogate: input.providerSubjectSurrogate,
              scopes: input.scopes,
              linkedAt: input.linkedAt,
            }),
          },
        };
      },
      rollback: async () => assert.fail('successful transaction must not roll back'),
    };
    const service = new InstagramSessionLinkService(
      new SessionExpiryMiddleware(sessions),
      adapter,
      transactions,
      { removeOrQueueInstagramToken: async () => assert.fail('successful link must retain token') },
      () => new Date(NOW),
    );

    const result = await service.link(access.locator, {
      authorizationCode: 'authorization-code',
      state: 'bound-state',
      redirectUri: 'https://park.example/oauth/callback',
    });

    assert.equal(result.linked, true);
    assert.equal(result.sessionId, access.session.sessionId);
    assert.equal(transactionInputSessionId, access.session.sessionId);
  });

  it('honors a transaction-time expiry rejection and durably queues token cleanup', async () => {
    const { sessions } = sessionHarness(
      '018f0f4e-7b32-7cc0-8000-000000000308' as SessionId,
    );
    const access = await sessions.resumeOrCreate();
    const { adapter } = successfulOAuth();
    let queued = 0;
    const service = new InstagramSessionLinkService(
      new SessionExpiryMiddleware(sessions),
      adapter,
      {
        linkInstagramAtomically: async () => ({
          committed: false,
          reason: 'SESSION_EXPIRED',
        }),
        rollback: async () => assert.fail('rejected transaction has nothing to roll back'),
      },
      {
        removeOrQueueInstagramToken: async () => {
          queued += 1;
          return 'QUEUED_FOR_RETRY';
        },
      },
      () => new Date(NOW),
    );

    const result = await service.link(access.locator, {
      authorizationCode: 'authorization-code',
      state: 'bound-state',
      redirectUri: 'https://park.example/oauth/callback',
    });
    assert.equal(result.linked, false);
    if (!result.linked) assert.equal(result.reason, 'SESSION_EXPIRED');
    assert.equal(queued, 1);
  });

  it('rolls back a committed link if the session expires before completion', async () => {
    const { sessions } = sessionHarness(
      '018f0f4e-7b32-7cc0-8000-000000000309' as SessionId,
    );
    const access = await sessions.resumeOrCreate();
    const { adapter } = successfulOAuth();
    let clockReads = 0;
    let rolledBack = false;
    const service = new InstagramSessionLinkService(
      new SessionExpiryMiddleware(sessions),
      adapter,
      {
        linkInstagramAtomically: async (input) => ({
          committed: true,
          transaction: {
            transactionId: 'transaction-expiry-race',
            before: snapshot(input.session),
            after: snapshot(input.session, {
              provider: 'INSTAGRAM',
              providerSubjectSurrogate: input.providerSubjectSurrogate,
              scopes: input.scopes,
              linkedAt: input.linkedAt,
            }),
          },
        }),
        rollback: async () => { rolledBack = true; return true; },
      },
      { removeOrQueueInstagramToken: async () => 'REMOVED' },
      () => clockReads++ === 0
        ? new Date(NOW)
        : new Date(access.session.expiresAt),
    );

    const result = await service.link(access.locator, {
      authorizationCode: 'authorization-code',
      state: 'bound-state',
      redirectUri: 'https://park.example/oauth/callback',
    });
    assert.equal(result.linked, false);
    if (!result.linked) assert.equal(result.reason, 'SESSION_EXPIRED');
    assert.equal(rolledBack, true);
  });

  it('fails closed when token cleanup cannot be completed or durably queued', async () => {
    const { sessions } = sessionHarness(
      '018f0f4e-7b32-7cc0-8000-000000000310' as SessionId,
    );
    const access = await sessions.resumeOrCreate();
    const { adapter } = successfulOAuth();
    const service = new InstagramSessionLinkService(
      new SessionExpiryMiddleware(sessions),
      adapter,
      {
        linkInstagramAtomically: async () => ({
          committed: false,
          reason: 'CONDITION_FAILED',
        }),
        rollback: async () => true,
      },
      {
        removeOrQueueInstagramToken: async () => {
          throw new Error('cleanup unavailable');
        },
      },
      () => new Date(NOW),
    );

    await assert.rejects(
      service.link(access.locator, {
        authorizationCode: 'authorization-code',
        state: 'bound-state',
        redirectUri: 'https://park.example/oauth/callback',
      }),
      SessionLinkRecoveryError,
    );
  });

  it('rolls back a preservation violation and removes the server-side token', async () => {
    const { sessions } = sessionHarness('018f0f4e-7b32-7cc0-8000-000000000302' as SessionId);
    const access = await sessions.resumeOrCreate();
    const { adapter } = successfulOAuth();
    const rolledBack: string[] = [];
    const removedTokens: string[] = [];
    const transactions: SessionLinkTransactionRepository = {
      linkInstagramAtomically: async (input) => {
        const before = snapshot(input.session);
        return {
          committed: true,
          transaction: {
            transactionId: 'transaction-corrupt',
            before,
            after: {
              ...snapshot(input.session, {
                provider: 'INSTAGRAM',
                providerSubjectSurrogate: input.providerSubjectSurrogate,
                scopes: input.scopes,
                linkedAt: input.linkedAt,
              }),
              visits: [],
            },
          },
        };
      },
      rollback: async (transactionId) => { rolledBack.push(transactionId); return true; },
    };
    const service = new InstagramSessionLinkService(
      new SessionExpiryMiddleware(sessions),
      adapter,
      transactions,
      {
        removeOrQueueInstagramToken: async (input) => {
          removedTokens.push(`${input.sessionId}:${input.providerSubjectSurrogate}`);
          return 'REMOVED';
        },
      },
      () => new Date(NOW),
    );

    const result = await service.link(access.locator, {
      authorizationCode: 'authorization-code',
      state: 'bound-state',
      redirectUri: 'https://park.example/oauth/callback',
    });

    assert.deepEqual(result, {
      linked: false,
      sessionId: access.session.sessionId,
      continueAsGuest: true,
      reason: 'PRESERVATION_VIOLATION',
    });
    assert.deepEqual(rolledBack, ['transaction-corrupt']);
    assert.equal(removedTokens.length, 1);
  });

  it('fails closed instead of claiming guest fallback when rollback is unconfirmed', async () => {
    const { sessions } = sessionHarness(
      '018f0f4e-7b32-7cc0-8000-000000000306' as SessionId,
    );
    const access = await sessions.resumeOrCreate();
    const { adapter } = successfulOAuth();
    const service = new InstagramSessionLinkService(
      new SessionExpiryMiddleware(sessions),
      adapter,
      {
        linkInstagramAtomically: async (input) => ({
          committed: true,
          transaction: {
            transactionId: 'transaction-unrecoverable',
            before: snapshot(input.session),
            after: { ...snapshot(input.session), visits: [] },
          },
        }),
        rollback: async () => false,
      },
      { removeOrQueueInstagramToken: async () => 'QUEUED_FOR_RETRY' },
      () => new Date(NOW),
    );

    await assert.rejects(
      service.link(access.locator, {
        authorizationCode: 'authorization-code',
        state: 'bound-state',
        redirectUri: 'https://park.example/oauth/callback',
      }),
      SessionLinkRecoveryError,
    );
  });
});

describe('Wave 3 storage recovery', () => {
  it('explains storage isolation and starts a new anonymous guest without social login', async () => {
    const { sessions } = sessionHarness('018f0f4e-7b32-7cc0-8000-000000000303' as SessionId);
    const calls: string[] = [];
    const storage: RecoverableBrowserSessionStore = {
      condition: async () => 'PRIVATE_ISOLATED',
      readLocator: async () => { calls.push('read'); return undefined; },
      writeLocator: async () => { calls.push('write'); },
    };
    const recovery = new SessionEntryRecoveryService(sessions, storage);

    assert.deepEqual(await recovery.enter(), {
      state: 'NEW_GUEST_REQUIRED',
      reason: 'PRIVATE_ISOLATED',
    });
    const access = await recovery.continueWithNewGuest();
    assert.equal(access.session.kind, 'ANONYMOUS');
    assert.deepEqual(calls, []);

    const markup = renderToStaticMarkup(
      <EntryRecoveryNotice reason="PRIVATE_ISOLATED" onContinue={() => undefined} />,
    );
    assert.match(markup, /cannot restore the previous profile automatically/i);
    assert.match(markup, /do not fingerprint/i);
    assert.match(markup, /Continue as a new guest/);
    assert.doesNotMatch(markup, /Instagram|social login/i);
  });

  it('retains the page-lifetime guest when locator persistence fails', async () => {
    const { sessions, repository } = sessionHarness(
      '018f0f4e-7b32-7cc0-8000-000000000305' as SessionId,
    );
    const recovery = new SessionEntryRecoveryService(sessions, {
      condition: async () => 'AVAILABLE',
      readLocator: async () => undefined,
      writeLocator: async () => { throw new Error('storage blocked'); },
    });

    const entry = await recovery.enter();
    assert.deepEqual(entry, { state: 'NEW_GUEST_REQUIRED', reason: 'UNAVAILABLE' });
    const continued = await recovery.continueWithNewGuest();
    assert.equal(repository.values.size, 1);
    assert.equal(continued.session, [...repository.values.values()][0]);
  });
});

const activeManifest: ActiveExhibitManifest = {
  manifestId: 'manifest.synthetic.wave3',
  schemaVersion: syntheticRiverGliderExhibit.schemaVersion,
  contentVersion: syntheticRiverGliderExhibit.contentVersion,
  locale: 'en',
  publishedAt: '2026-01-15T10:00:00Z',
  entries: [{
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    animalId: syntheticRiverGliderExhibit.animalId,
    opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
    contentVersion: syntheticRiverGliderExhibit.contentVersion,
    locale: 'en',
    status: 'APPROVED',
    leadContentAvailable: true,
    bundleKey: 'immutable/river-glider.json',
  }],
};

const exhibitBody = canonicalJson(syntheticRiverGliderExhibit);
const wrapperBody = canonicalJson(syntheticPilotWrapperBundle);
const wrapperKey = 'immutable/wrappers.json';
const authenticatedManifest = {
  schemaVersion: syntheticRiverGliderExhibit.schemaVersion,
  contentVersion: syntheticRiverGliderExhibit.contentVersion,
  locale: 'en' as const,
  publishedAt: '2026-01-15T10:00:00Z',
  wrapperBundleKey: wrapperKey,
  wrapperBundleIntegritySha256: sha256Integrity(wrapperBody),
  exhibits: [{
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    animalId: syntheticRiverGliderExhibit.animalId,
    opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
    bundleKey: activeManifest.entries[0]!.bundleKey,
    bundleIntegritySha256: sha256Integrity(exhibitBody),
    status: 'APPROVED' as const,
    effectiveAt: syntheticRiverGliderExhibit.effectiveAt,
  }],
};

function authenticatedContent(overrides: {
  readonly manifest?: unknown;
  readonly exhibit?: string;
  readonly wrappers?: string;
  readonly onLoad?: () => void;
} = {}): ChatContentRepository {
  return {
    loadActiveManifest: async () => {
      overrides.onLoad?.();
      return overrides.manifest ?? authenticatedManifest;
    },
    loadImmutableObject: async (key) => {
      if (key === activeManifest.entries[0]!.bundleKey) {
        return { body: overrides.exhibit ?? exhibitBody };
      }
      if (key === wrapperKey) return { body: overrides.wrappers ?? wrapperBody };
      return undefined;
    },
  };
}

async function chatHarness(options: {
  readonly bedrock?: BedrockRerankingAdapter;
  readonly content?: ChatContentRepository;
  readonly now?: () => Date;
} = {}) {
  const { sessions } = sessionHarness(
    '018f0f4e-7b32-7cc0-8000-000000000304' as SessionId,
    options.now ?? (() => new Date(NOW)),
  );
  const access = await sessions.resumeOrCreate();
  const resolver = new OpaqueExhibitCodeResolver({ getActive: async () => activeManifest });
  const orchestrator = new DeterministicChatOrchestrator({
    expiry: new SessionExpiryMiddleware(sessions),
    resolver,
    content: options.content ?? authenticatedContent(),
    rateLimiter: { allow: async () => true },
    thresholds: { direct: 0.8, closest: 0.4 },
    circuit: new CircuitBreaker({ failureThreshold: 1, resetAfterMs: 60_000 }),
    ...(options.bedrock === undefined ? {} : { bedrock: options.bedrock }),
    requestId: () => 'request-wave-3',
    now: options.now ?? (() => new Date(NOW)),
  });
  return { access, orchestrator };
}

async function ask(question: string): Promise<CuratedChatResponse> {
  const { access, orchestrator } = await chatHarness();
  return orchestrator.answer({
    locator: access.locator,
    opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
    question,
  });
}

describe('Wave 3 deterministic chat and provenance gate', () => {
  it('assembles direct, closest, unavailable, and safety responses from approved records only', async () => {
    const direct = await ask('habitat activity dusk');
    const closest = await ask('habitat telescope');
    const unavailable = await ask('banana telescope');
    const safety = await ask('How can I feed the animal?');

    assert.equal(direct.mode, 'DIRECT');
    assert.equal(direct.fragments[0]?.exactText, syntheticRiverGliderExhibit.facts[0]!.variants.general.text);
    assert.equal(closest.mode, 'CLOSEST');
    assert.match(closest.wrapperId, /closest/);
    assert.equal(unavailable.mode, 'UNAVAILABLE');
    assert.deepEqual(unavailable.fragments, []);
    assert.equal(safety.mode, 'SAFETY_REDIRECT');
    assert.equal(safety.wrapperId, 'wrapper.safetyBoundary');
    assert.deepEqual(safety.fragments, []);
    for (const response of [direct, closest, unavailable, safety]) {
      assert.equal(response.exhibitId, syntheticRiverGliderExhibit.exhibitId);
      assert.equal(response.contentVersion, syntheticRiverGliderExhibit.contentVersion);
      assert.deepEqual(
        response.suggestedTopicKeys,
        syntheticRiverGliderExhibit.safeTopicSuggestions.map((topic) => topic.topicKey),
      );
    }
  });

  it('uses only the approved enthusiast variant when explicit depth is supplied', async () => {
    const { access, orchestrator } = await chatHarness();
    const response = await orchestrator.answer({
      locator: access.locator,
      opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
      question: 'habitat activity dusk',
      depth: 'ENTHUSIAST',
    });
    assert.equal(response.mode, 'DIRECT');
    assert.equal(response.fragments[0]?.variant, 'enthusiast');
    assert.equal(
      response.fragments[0]?.exactText,
      syntheticRiverGliderExhibit.facts[0]!.variants.enthusiast!.text,
    );
    assert.match(response.fragments[0]!.exactText, /which means/i);
  });

  it('rejects schema-valid content whose immutable bytes fail manifest integrity', async () => {
    for (const content of [
      authenticatedContent({ exhibit: `${exhibitBody} ` }),
      authenticatedContent({ wrappers: `${wrapperBody} ` }),
    ]) {
      const { access, orchestrator } = await chatHarness({ content });
      await assert.rejects(
        orchestrator.answer({
          locator: access.locator,
          opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
          question: 'habitat activity dusk',
        }),
        (error: unknown) => error instanceof ChatOrchestrationError && error.issue === 'CONTENT_UNAVAILABLE',
      );
    }
  });

  it('turns a structured Bedrock unsafe label into the exact reviewed redirect', async () => {
    const bedrock = new BedrockRerankingAdapter({
      invokeStructured: async () => ({
        safetyLabel: 'UNSAFE',
        intentLabel: 'UNKNOWN',
        candidateIds: [],
      }),
    });
    const { access, orchestrator } = await chatHarness({ bedrock });
    const response = await orchestrator.answer({
      locator: access.locator,
      opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
      question: 'habitat activity dusk',
    });
    assert.equal(response.mode, 'SAFETY_REDIRECT');
    assert.equal(response.wrapperId, 'wrapper.safetyBoundary');
    assert.deepEqual(response.fragments, []);
  });

  it('rejects substitution between approved safety wrappers', async () => {
    const response = await ask('An animal escaped and a guest is in danger');
    assert.equal(response.wrapperId, 'wrapper.parkSafety');
    assert.throws(
      () => enforceCuratedResponseProvenance({
        response: { ...response, wrapperId: 'wrapper.outOfScope' },
        bundle: syntheticRiverGliderExhibit,
        wrappers: syntheticPilotWrapperBundle,
        expectedExpiresAt: response.expiresAt,
        expectedWrapperId: response.wrapperId,
      }),
      (error: unknown) => error instanceof ChatOrchestrationError && error.issue === 'PROVENANCE_REJECTED',
    );
  });

  it('ignores caller-supplied relevance vectors and binds embeddings to the server provider', async () => {
    const embeddedBundle = {
      ...syntheticRiverGliderExhibit,
      facts: syntheticRiverGliderExhibit.facts.map((fact, index) => ({
        ...fact,
        embedding: index === 0 ? [1, 0] : [0, 1],
      })),
    };
    const embeddedBody = canonicalJson(embeddedBundle);
    const manifest = {
      ...authenticatedManifest,
      exhibits: authenticatedManifest.exhibits.map((entry) => ({
        ...entry,
        bundleIntegritySha256: sha256Integrity(embeddedBody),
      })),
    };
    const { access, orchestrator } = await chatHarness({
      content: authenticatedContent({ manifest, exhibit: embeddedBody }),
    });
    const response = await orchestrator.answer({
      locator: access.locator,
      opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
      question: 'banana telescope',
      queryEmbedding: [1, 0],
    } as Parameters<typeof orchestrator.answer>[0]);
    assert.equal(response.mode, 'UNAVAILABLE');
  });

  it('rejects a response if the session expires during orchestration', async () => {
    let current = new Date(NOW);
    const { access, orchestrator } = await chatHarness({
      now: () => new Date(current),
      content: authenticatedContent({
        onLoad: () => { current = new Date('2026-01-18T12:00:00.000Z'); },
      }),
    });
    await assert.rejects(
      orchestrator.answer({
        locator: access.locator,
        opaqueExhibitCode: syntheticRiverGliderExhibit.opaqueExhibitCode,
        question: 'habitat activity dusk',
      }),
      SessionExpiredError,
    );
  });

  it('fails closed when an approved factual fragment is altered', async () => {
    const response = await ask('habitat activity dusk');
    const tampered = {
      ...response,
      fragments: response.fragments.map((fragment) => ({
        ...fragment,
        exactText: `${fragment.exactText} Unapproved model prose.`,
      })),
    };
    assert.throws(
      () => enforceCuratedResponseProvenance({
        response: tampered,
        bundle: syntheticRiverGliderExhibit,
        wrappers: syntheticPilotWrapperBundle,
        expectedExpiresAt: response.expiresAt,
        expectedWrapperId: response.wrapperId,
      }),
      (error: unknown) => error instanceof ChatOrchestrationError && error.issue === 'PROVENANCE_REJECTED',
    );
  });
});

describe('Wave 3 initial React exhibit experience', () => {
  it('renders the lead fact before one question, restores the saved answer, and renders gated chat', async () => {
    const response = await ask('habitat activity dusk');
    const savedOption = syntheticRiverGliderExhibit.behavioralQuestion.options[1]!;
    const markup = renderToStaticMarkup(
      <ExhibitExperience
        bundle={syntheticRiverGliderExhibit}
        wrappers={syntheticPilotWrapperBundle}
        savedAnswer={{
          questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
          optionId: savedOption.optionId,
        }}
        response={response}
        expectedResponseWrapperId={response.wrapperId}
        sessionExpiresAt={response.expiresAt}
        now={NOW}
        onAnswer={() => undefined}
        onAsk={() => undefined}
      />,
    );

    assert.ok(markup.indexOf(syntheticRiverGliderExhibit.facts[0]!.variants.general.text) < markup.indexOf(syntheticRiverGliderExhibit.behavioralQuestion.promptGeneral.text));
    assert.equal((markup.match(/type="radio"/g) ?? []).length, syntheticRiverGliderExhibit.behavioralQuestion.options.length);
    assert.match(markup, new RegExp(`checked="" value="${savedOption.optionId}"`));
    assert.match(markup, /role="status" aria-live="polite"/);
    assert.match(markup, new RegExp(response.fragments[0]!.exactText));
    assert.match(markup, /<textarea[^>]*maxLength="500"/);
  });

  it('shows content unavailable instead of an unapproved lead fact', () => {
    const markup = renderToStaticMarkup(
      <ExhibitExperience
        bundle={{
          ...syntheticRiverGliderExhibit,
          facts: syntheticRiverGliderExhibit.facts.map((fact, index) =>
            index === 0 ? { ...fact, status: 'RETIRED' as const } : fact,
          ),
        }}
        wrappers={syntheticPilotWrapperBundle}
        sessionExpiresAt="2026-01-18T12:00:00.000Z"
        now={NOW}
        onAnswer={() => undefined}
        onAsk={() => undefined}
      />,
    );
    assert.match(markup, /Content unavailable/);
    assert.doesNotMatch(markup, /Choose what fits you/);
  });

  it('rejects a chat response whose expiry is not the trusted route session expiry', async () => {
    const response = await ask('habitat activity dusk');
    const markup = renderToStaticMarkup(
      <ExhibitExperience
        bundle={syntheticRiverGliderExhibit}
        wrappers={syntheticPilotWrapperBundle}
        response={response}
        expectedResponseWrapperId={response.wrapperId}
        sessionExpiresAt="2026-01-18T13:00:00.000Z"
        now={NOW}
        onAnswer={() => undefined}
        onAsk={() => undefined}
      />,
    );
    assert.match(markup, /Content unavailable/);
    assert.doesNotMatch(markup, /Here is a park-verified detail/);
  });
});

describe('Wave 3 first-load offline state', () => {
  it('uses a dedicated truthful state and never renders a partial animal experience', () => {
    assert.deepEqual(
      resolveExhibitRouteLoadState({ online: false, hasCachedApprovedContent: false }),
      { state: 'UNCACHED_OFFLINE' },
    );
    assert.deepEqual(
      resolveExhibitRouteLoadState({ online: false, hasCachedApprovedContent: true }),
      { state: 'LOAD_CACHED_EXHIBIT' },
    );
    const markup = renderToStaticMarkup(<FirstLoadOfflineState />);
    assert.match(markup, /First-time loading is unavailable offline/);
    assert.match(markup, /cannot be guaranteed without a connection/);
    assert.doesNotMatch(markup, /Silverleaf River Glider|Choose what fits you/);
  });
});
