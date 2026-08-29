import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  ChatOrchestrationError,
  CompanionChatExpiryController,
  CompanionChatStatusRegion,
  ExhibitExperience,
  ExpiringExhibitExperience,
  OfflineSynchronizationError,
  SessionExpiredError,
  resolveCompanionChatUiError,
  syntheticPilotWrapperBundle,
  syntheticRiverGliderExhibit,
  type CompanionChatUiState,
  type CuratedChatResponse,
} from '../src/index.js';

const NOW = new Date('2026-01-16T12:00:00Z');
const EXPIRES_AT = '2026-01-18T12:00:00.000Z';

function response(
  mode: CuratedChatResponse['mode'],
  wrapperId: string,
): CuratedChatResponse {
  const factual = mode === 'DIRECT' || mode === 'CLOSEST';
  const fact = syntheticRiverGliderExhibit.facts[0]!;
  return {
    requestId: `request-${mode.toLowerCase()}`,
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    contentVersion: syntheticRiverGliderExhibit.contentVersion,
    locale: 'en',
    mode,
    wrapperId,
    fragments: factual
      ? [{
          factId: fact.factId,
          variant: 'general',
          locale: 'en',
          textKey: fact.variants.general.key,
          exactText: fact.variants.general.text,
        }]
      : [],
    suggestedTopicKeys: syntheticRiverGliderExhibit.safeTopicSuggestions.map(
      (topic) => topic.topicKey,
    ),
    expiresAt: EXPIRES_AT,
  };
}

function renderStatus(state: CompanionChatUiState): string {
  return renderToStaticMarkup(
    <CompanionChatStatusRegion
      state={state}
      bundle={syntheticRiverGliderExhibit}
      wrappers={syntheticPilotWrapperBundle}
      expectedExpiresAt={EXPIRES_AT}
      onRetry={() => undefined}
    />,
  );
}

function renderExperience(state: CompanionChatUiState): string {
  return renderToStaticMarkup(
    <ExhibitExperience
      bundle={syntheticRiverGliderExhibit}
      wrappers={syntheticPilotWrapperBundle}
      savedAnswer={{
        questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
        optionId: syntheticRiverGliderExhibit.behavioralQuestion.options[0]!.optionId,
      }}
      chatState={state}
      sessionExpiresAt={EXPIRES_AT}
      now={NOW}
      onAnswer={() => undefined}
      onAsk={() => undefined}
      onRetry={() => undefined}
    />,
  );
}

describe('Wave 5 truthful status-region integration', () => {
  it('renders direct, closest, unavailable, and safety outcomes using reviewed wrappers', () => {
    const cases = [
      ['DIRECT', 'wrapper.synthetic.direct.v1'],
      ['CLOSEST', 'wrapper.synthetic.closest.v1'],
      ['UNAVAILABLE', 'wrapper.synthetic.unavailable.v1'],
      ['SAFETY_REDIRECT', 'wrapper.safetyBoundary'],
    ] as const;

    for (const [mode, wrapperId] of cases) {
      const markup = renderStatus({
        state: 'ANSWER',
        response: response(mode, wrapperId),
        expectedWrapperId: wrapperId,
      });
      const wrapper = syntheticPilotWrapperBundle.wrappers.find(
        (candidate) => candidate.wrapperId === wrapperId,
      )!;
      assert.match(markup, /role="status"/);
      assert.match(markup, new RegExp(wrapper.text.text));
      if (mode === 'DIRECT' || mode === 'CLOSEST') {
        assert.match(markup, new RegExp(syntheticRiverGliderExhibit.facts[0]!.variants.general.text));
      } else {
        assert.doesNotMatch(markup, /Silverleaf river gliders rest/);
      }
    }
  });

  it('announces throttling, retry, and synchronization without rendering exception text', () => {
    const cases: readonly [CompanionChatUiState, RegExp, boolean][] = [
      [{ state: 'RATE_LIMITED' }, /many questions/i, true],
      [{ state: 'RETRYABLE_FAILURE' }, /could not be completed/i, true],
      [{ state: 'SYNCING' }, /Synchronizing saved activity/i, false],
      [{ state: 'SYNCED', synchronizedEventCount: 2 }, /activity is synchronized/i, false],
      [{ state: 'SYNC_FAILED' }, /remains queued/i, true],
      [{ state: 'CONTENT_UNAVAILABLE' }, /Verified content is not available/i, false],
    ];

    for (const [state, expected, retryable] of cases) {
      const markup = renderStatus(state);
      assert.match(markup, expected);
      assert.equal(markup.includes('Try again'), retryable);
      assert.doesNotMatch(markup, /provider stack|raw prompt|unapproved/i);
    }
  });

  it('disables chat input while throttled or synchronizing but keeps approved cached content visible', () => {
    for (const state of [{ state: 'RATE_LIMITED' }, { state: 'SYNCING' }] as const) {
      const markup = renderExperience(state);
      assert.match(markup, /<textarea[^>]*disabled=""/);
      assert.match(markup, /<button[^>]*type="submit"[^>]*disabled=""/);
      assert.match(markup, /Silverleaf river gliders rest/);
    }
  });

  it('fails closed on tampered factual text and never renders the tampering', () => {
    const approved = response('DIRECT', 'wrapper.synthetic.direct.v1');
    const tamperedText = 'Unapproved provider-authored animal claim.';
    const markup = renderStatus({
      state: 'ANSWER',
      response: {
        ...approved,
        fragments: approved.fragments.map((fragment) => ({
          ...fragment,
          exactText: tamperedText,
        })),
      },
      expectedWrapperId: approved.wrapperId,
    });

    assert.match(markup, /Verified content is not available/);
    assert.doesNotMatch(markup, new RegExp(tamperedText));
  });

  it('removes exhibit, saved answer, chat, profile, and trail content at exact expiry', () => {
    const markup = renderToStaticMarkup(
      <ExhibitExperience
        bundle={syntheticRiverGliderExhibit}
        wrappers={syntheticPilotWrapperBundle}
        savedAnswer={{
          questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
          optionId: syntheticRiverGliderExhibit.behavioralQuestion.options[0]!.optionId,
        }}
        sessionExpiresAt={EXPIRES_AT}
        now={new Date(EXPIRES_AT)}
        onAnswer={() => undefined}
        onAsk={() => undefined}
      />,
    );

    assert.match(markup, /data-route-state="session-expired"/);
    assert.match(markup, /chat, profile, and trail are no longer available/i);
    assert.doesNotMatch(markup, /Silverleaf River Glider|type="radio"|<textarea/);
  });

  it('binds the mounted exhibit composition to the observable expiry controller', () => {
    const expiryController = new CompanionChatExpiryController({
      sessionId: '018f0f4e-7b32-7cc0-8000-000000000505',
      expiresAt: EXPIRES_AT,
      now: () => new Date(EXPIRES_AT),
      offlineStorage: { clearSession: async () => undefined },
      sessionCacheStorage: { clearSession: async () => undefined },
      sessionMetadataStorage: { clearSession: async () => undefined },
    });
    const markup = renderToStaticMarkup(
      <ExpiringExhibitExperience
        expiryController={expiryController}
        bundle={syntheticRiverGliderExhibit}
        wrappers={syntheticPilotWrapperBundle}
        savedAnswer={{
          questionId: syntheticRiverGliderExhibit.behavioralQuestion.questionId,
          optionId: syntheticRiverGliderExhibit.behavioralQuestion.options[0]!.optionId,
        }}
        sessionExpiresAt={EXPIRES_AT}
        now={NOW}
        onAnswer={() => undefined}
        onAsk={() => undefined}
      />,
    );
    assert.match(markup, /data-route-state="session-expired"/);
    assert.doesNotMatch(markup, /Silverleaf River Glider|type="radio"|<textarea/);
  });

  it('maps service errors to closed UI states without exposing their messages', () => {
    assert.deepEqual(
      resolveCompanionChatUiError(new ChatOrchestrationError('RATE_LIMITED', 'secret detail')),
      { state: 'RATE_LIMITED' },
    );
    assert.deepEqual(
      resolveCompanionChatUiError(new ChatOrchestrationError('PROVENANCE_REJECTED', 'secret detail')),
      { state: 'CONTENT_UNAVAILABLE' },
    );
    assert.deepEqual(resolveCompanionChatUiError(new SessionExpiredError()), {
      state: 'SESSION_EXPIRED',
    });
    assert.deepEqual(
      resolveCompanionChatUiError(
        new OfflineSynchronizationError('SESSION_MISMATCH', 'secret detail'),
      ),
      { state: 'SYNC_FAILED' },
    );
    assert.deepEqual(resolveCompanionChatUiError(new Error('secret detail')), {
      state: 'RETRYABLE_FAILURE',
    });
  });
});
