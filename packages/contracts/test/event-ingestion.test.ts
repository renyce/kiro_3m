import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  AnonymousSessionService,
  CompanionChatClientEventEmitter,
  CompanionEventIngestionService,
  InMemoryCompanionEventRepository,
  SessionExpiryMiddleware,
  createAnonymousSession,
  signSessionLocator,
  syntheticRiverGliderExhibit,
  type AnonymousSession,
  type AnonymousSessionRepository,
  type OutboxEventDraft,
  type QueuedOutboxEvent,
} from '../src/index.js';

const SESSION_ID = '018f0c10-7b2d-7abc-8def-1234567890ab';
const SIGNING_KEY = 'wave-4-test-signing-key-at-least-32-bytes';
const NOW = new Date('2026-01-16T00:00:00Z');

async function ingestionHarness(options: {
  readonly now?: () => Date;
  readonly onContentLoad?: () => void;
  readonly beforeEventCommit?: () => void;
} = {}) {
  const now = options.now ?? (() => NOW);
  const session = createAnonymousSession(
    { now: () => NOW },
    { generate: () => SESSION_ID },
  );
  const repository: AnonymousSessionRepository = {
    create: async () => undefined,
    getById: async () => session,
  };
  const sessions = new AnonymousSessionService(repository, SIGNING_KEY, { now });
  const expiry = new SessionExpiryMiddleware(sessions);
  const locator = await signSessionLocator(session.sessionId, SIGNING_KEY);
  const recomputations: string[][] = [];
  const events = new InMemoryCompanionEventRepository(
    { now },
    options.beforeEventCommit,
  );
  const service = new CompanionEventIngestionService(
    expiry,
    {
      loadApprovedBundle: async () => {
        options.onContentLoad?.();
        return syntheticRiverGliderExhibit;
      },
    },
    events,
    {
      recomputeIfSessionActive: async ({ answers, expiresAt }) => {
        if (now().getTime() >= Date.parse(expiresAt)) return false;
        recomputations.push(answers.map((answer) => answer.optionId));
        return true;
      },
    },
    { now },
  );
  return { service, session, locator, recomputations, events };
}

function event(input: Partial<OutboxEventDraft> & Pick<OutboxEventDraft, 'eventId' | 'eventType' | 'payload'>): OutboxEventDraft {
  return {
    sessionId: SESSION_ID,
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    occurredAt: '2026-01-15T23:00:00Z',
    schemaVersion: syntheticRiverGliderExhibit.schemaVersion,
    contentVersion: syntheticRiverGliderExhibit.contentVersion,
    locale: 'en',
    ...input,
  };
}

describe('Wave 4 event ingestion', () => {
  it('deduplicates visits and follow-ups and projects one current answer by server receipt', async () => {
    const { service, locator, recomputations } = await ingestionHarness();
    const opened = event({
      eventId: '018f0c10-7b2d-7001-8000-000000000001',
      eventType: 'EXHIBIT_OPENED',
      payload: {},
    });
    const first = await service.ingest(locator, opened);
    const duplicate = await service.ingest(locator, opened);
    assert.equal(first.state.visitedExhibitIds.length, 1);
    assert.equal(duplicate.status, 'DUPLICATE');
    assert.equal(duplicate.state.visitedExhibitIds.length, 1);

    const answer = event({
      eventId: '018f0c10-7b2d-7002-8000-000000000002',
      eventType: 'BEHAVIOR_ANSWER_SET',
      payload: {
        questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
        optionId: syntheticRiverGliderExhibit.behavioralQuestion.options[0]!.optionId,
        traitMappingVersion: syntheticRiverGliderExhibit.behavioralQuestion.traitMappingVersion,
      },
    });
    await service.ingest(locator, answer);
    await service.ingest(locator, answer);
    assert.deepEqual(recomputations, [[syntheticRiverGliderExhibit.behavioralQuestion.options[0]!.optionId]]);

    const revised = event({
      eventId: '018f0c10-7b2d-7003-8000-000000000003',
      eventType: 'BEHAVIOR_ANSWER_SET',
      payload: {
        questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
        optionId: syntheticRiverGliderExhibit.behavioralQuestion.options[1]!.optionId,
        traitMappingVersion: syntheticRiverGliderExhibit.behavioralQuestion.traitMappingVersion,
      },
    });
    const revision = await service.ingest(locator, revised);
    assert.equal(revision.state.answers.length, 1);
    assert.equal(revision.state.answers[0]?.optionId, syntheticRiverGliderExhibit.behavioralQuestion.options[1]!.optionId);
    assert.equal(recomputations.length, 2);

    const followUp = event({
      eventId: '018f0c10-7b2d-7004-8000-000000000004',
      eventType: 'FOLLOW_UP_ACCEPTED',
      payload: {},
    });
    const accepted = await service.ingest(locator, followUp);
    const acceptedAgain = await service.ingest(locator, followUp);
    assert.equal(accepted.state.acceptedFollowUpCount, 1);
    assert.equal(acceptedAgain.state.acceptedFollowUpCount, 1);
    assert.equal('question' in followUp.payload, false);
  });

  it('rejects events at expiry and unapproved option identifiers', async () => {
    const { service, locator, session } = await ingestionHarness();
    await assert.rejects(
      service.ingest(locator, event({
        eventId: '018f0c10-7b2d-7005-8000-000000000005',
        eventType: 'EXHIBIT_OPENED',
        payload: {},
        occurredAt: (session as AnonymousSession).expiresAt,
      })),
      /occurred after session expiry/,
    );
    await assert.rejects(
      service.ingest(locator, event({
        eventId: '018f0c10-7b2d-7006-8000-000000000006',
        eventType: 'BEHAVIOR_ANSWER_SET',
        payload: {
          questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
          optionId: 'option.not-approved.v1',
          traitMappingVersion: syntheticRiverGliderExhibit.behavioralQuestion.traitMappingVersion,
        },
      })),
      /approved option/,
    );
  });

  it('client emitters queue approved IDs and no raw accepted-question text', async () => {
    const queued: OutboxEventDraft[] = [];
    const storage = {
      enqueueEvent: async (draft: OutboxEventDraft) => {
        queued.push(draft);
        return { ...draft, localSequence: queued.length, enqueuedAt: NOW.toISOString() } as QueuedOutboxEvent;
      },
      saveCurrentAnswer: async (_answer: unknown, draft: OutboxEventDraft) => {
        queued.push(draft);
        return {
          answer: { eventId: draft.eventId, localSequence: queued.length },
          event: { ...draft, localSequence: queued.length, enqueuedAt: NOW.toISOString() },
        } as Awaited<ReturnType<import('../src/index.js').CompanionChatOfflineStorage['saveCurrentAnswer']>>;
      },
    };
    const emitter = new CompanionChatClientEventEmitter({
      sessionId: SESSION_ID,
      storage,
      now: () => NOW,
    });
    await emitter.emitExhibitOpened(syntheticRiverGliderExhibit);
    await emitter.emitBehaviorAnswerSet(
      syntheticRiverGliderExhibit,
      syntheticRiverGliderExhibit.behavioralQuestion.options[0]!.optionId,
    );
    await emitter.emitFollowUpAccepted(syntheticRiverGliderExhibit);

    assert.deepEqual(queued.map((item) => item.eventType), [
      'EXHIBIT_OPENED',
      'BEHAVIOR_ANSWER_SET',
      'FOLLOW_UP_ACCEPTED',
    ]);
    assert.deepEqual(queued[2]?.payload, {});
    assert.equal(JSON.stringify(queued).includes('raw question'), false);
  });
});

describe('Wave 4 event-ingestion expiry race', () => {
  it('reauthorizes after content loading and performs no canonical write at expiry', async () => {
    let serverNow = NOW;
    const { service, locator, session } = await ingestionHarness({
      now: () => serverNow,
      onContentLoad: () => { serverNow = new Date('2026-01-18T00:00:00Z'); },
    });
    await assert.rejects(
      service.ingest(locator, event({
        eventId: '018f0c10-7b2d-7007-8000-000000000007',
        eventType: 'EXHIBIT_OPENED',
        payload: {},
      })),
      /Session has expired/,
    );
    assert.equal(session.expiresAt, serverNow.toISOString());
  });

  it('atomically rejects an event when expiry is reached inside repository commit', async () => {
    let serverNow = NOW;
    let sessionExpiry = '';
    const { service, locator, session, events, recomputations } = await ingestionHarness({
      now: () => serverNow,
      beforeEventCommit: () => { serverNow = new Date(sessionExpiry); },
    });
    sessionExpiry = session.expiresAt;

    await assert.rejects(
      service.ingest(locator, event({
        eventId: '018f0c10-7b2d-7008-8000-000000000008',
        eventType: 'EXHIBIT_OPENED',
        payload: {},
      })),
      (error: unknown) =>
        error instanceof Error && /transaction reached the session expiry boundary/.test(error.message),
    );
    assert.equal(events.appliedEventCount, 0);
    assert.deepEqual(recomputations, []);
  });
});