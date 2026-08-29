import { useMemo, useState } from 'react';

import {
  CompanionChatExpiryController,
  EntryRecoveryNotice,
  ExhibitExperience,
  ExpiringExhibitExperience,
  FirstLoadOfflineState,
  syntheticPilotWrapperBundle,
  syntheticRiverGliderExhibit,
  type CompanionChatUiState,
  type CuratedChatResponse,
  type DepthMode,
} from '../src/index.js';

const NOW = new Date('2026-01-16T12:00:00.000Z');
const EXPIRES_AT = '2026-01-18T12:00:00.000Z';

function directResponse(): CuratedChatResponse {
  const fact = syntheticRiverGliderExhibit.facts[0]!;
  return {
    requestId: 'request-wave-6-browser',
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    contentVersion: syntheticRiverGliderExhibit.contentVersion,
    locale: 'en',
    mode: 'DIRECT',
    wrapperId: 'wrapper.synthetic.direct.v1',
    fragments: [{
      factId: fact.factId,
      variant: 'general',
      locale: 'en',
      textKey: fact.variants.general.key,
      exactText: fact.variants.general.text,
    }],
    suggestedTopicKeys: syntheticRiverGliderExhibit.safeTopicSuggestions.map(
      (topic) => topic.topicKey,
    ),
    expiresAt: EXPIRES_AT,
  };
}

function stateFromName(name: string): CompanionChatUiState {
  if (name === 'ANSWER') {
    return {
      state: 'ANSWER',
      response: directResponse(),
      expectedWrapperId: 'wrapper.synthetic.direct.v1',
    };
  }
  if (name === 'CONTENT_UNAVAILABLE') return { state: 'CONTENT_UNAVAILABLE' };
  if (name === 'RATE_LIMITED') return { state: 'RATE_LIMITED' };
  if (name === 'RETRYABLE_FAILURE') return { state: 'RETRYABLE_FAILURE' };
  if (name === 'SYNCING') return { state: 'SYNCING' };
  if (name === 'SYNCED') return { state: 'SYNCED', synchronizedEventCount: 2 };
  if (name === 'SYNC_FAILED') return { state: 'SYNC_FAILED' };
  return { state: 'IDLE' };
}

export function StateExperienceStory(props: { readonly stateName: string }) {
  return (
    <ExhibitExperience
      bundle={syntheticRiverGliderExhibit}
      wrappers={syntheticPilotWrapperBundle}
      chatState={stateFromName(props.stateName)}
      sessionExpiresAt={EXPIRES_AT}
      now={NOW}
      onAnswer={() => undefined}
      onAsk={() => undefined}
      onRetry={() => undefined}
    />
  );
}

export function InteractiveExperienceStory() {
  const [depth, setDepth] = useState<DepthMode>('GENERAL');
  const [savedAnswer, setSavedAnswer] = useState<{
    readonly questionId: string;
    readonly optionId: string;
    readonly traitMappingVersion: string;
  }>();
  const [asked, setAsked] = useState('');

  return (
    <>
      <ExhibitExperience
        bundle={syntheticRiverGliderExhibit}
        wrappers={syntheticPilotWrapperBundle}
        sessionExpiresAt={EXPIRES_AT}
        now={NOW}
        depth={depth}
        savedAnswer={savedAnswer}
        onDepthChange={setDepth}
        onAnswer={setSavedAnswer}
        onAsk={(question, selectedDepth) => setAsked(`${selectedDepth}:${question}`)}
      />
      <form hidden aria-hidden="true">
        <input data-testid="selected-depth" readOnly value={depth} />
        <input data-testid="selected-option" readOnly value={savedAnswer?.optionId ?? ''} />
        <input data-testid="asked-question" readOnly value={asked} />
      </form>
    </>
  );
}

export function LiveRegionTransitionStory() {
  const [state, setState] = useState<CompanionChatUiState>({ state: 'SYNC_FAILED' });
  const retry = () => {
    setState({ state: 'SYNCING' });
    window.setTimeout(() => setState({ state: 'SYNCED', synchronizedEventCount: 2 }), 100);
  };
  return (
    <ExhibitExperience
      bundle={syntheticRiverGliderExhibit}
      wrappers={syntheticPilotWrapperBundle}
      chatState={state}
      sessionExpiresAt={EXPIRES_AT}
      now={NOW}
      onAnswer={() => undefined}
      onAsk={() => undefined}
      onRetry={retry}
    />
  );
}

export function ExpiryTransitionStory() {
  const expiry = useMemo(() => {
    const expiresAt = new Date(Date.now() + 1_500).toISOString();
    return {
      expiresAt,
      controller: new CompanionChatExpiryController({
        sessionId: 'session-wave-6-browser-expiry',
        expiresAt,
        offlineStorage: { clearSession: async () => undefined },
        sessionCacheStorage: { clearSession: async () => undefined },
        sessionMetadataStorage: { clearSession: async () => undefined },
      }),
    };
  }, []);

  return (
    <ExpiringExhibitExperience
      bundle={syntheticRiverGliderExhibit}
      wrappers={syntheticPilotWrapperBundle}
      sessionExpiresAt={expiry.expiresAt}
      now={new Date()}
      expiryController={expiry.controller}
      onAnswer={() => undefined}
      onAsk={() => undefined}
    />
  );
}

export function FirstLoadOfflineStory() {
  return <FirstLoadOfflineState onRetry={() => undefined} />;
}

export function EntryRecoveryStory() {
  return <EntryRecoveryNotice reason="PRIVATE_ISOLATED" onContinue={() => undefined} />;
}
