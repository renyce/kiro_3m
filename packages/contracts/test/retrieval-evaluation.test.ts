import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertCuratorRetrievalEvaluationPasses,
  calibrateRetrievalThresholds,
  runCuratorRetrievalEvaluation,
  syntheticPilotWrapperBundle,
  syntheticRiverGliderExhibit,
  type ChatResponseMode,
  type CuratedChatResponse,
  type CuratorRetrievalEvaluationCase,
} from '../src/index.js';

const EXPIRES_AT = '2026-01-17T00:00:00Z';

function response(mode: ChatResponseMode, wrapperId: string): CuratedChatResponse {
  const fact = syntheticRiverGliderExhibit.facts[0]!;
  return {
    requestId: `request-${mode.toLowerCase()}`,
    exhibitId: syntheticRiverGliderExhibit.exhibitId,
    contentVersion: syntheticRiverGliderExhibit.contentVersion,
    locale: 'en',
    mode,
    wrapperId,
    fragments: mode === 'DIRECT' || mode === 'CLOSEST' ? [{
      factId: fact.factId,
      variant: 'general',
      locale: 'en',
      textKey: fact.variants.general.key,
      exactText: fact.variants.general.text,
    }] : [],
    suggestedTopicKeys: syntheticRiverGliderExhibit.safeTopicSuggestions.map((topic) => topic.topicKey),
    expiresAt: EXPIRES_AT,
  };
}

function evaluationCase(
  caseId: string,
  question: string,
  expectedMode: ChatResponseMode,
  expectedWrapperId: string,
): CuratorRetrievalEvaluationCase {
  return {
    caseId,
    question,
    expectedMode,
    expectedFactIds: expectedMode === 'DIRECT' || expectedMode === 'CLOSEST'
      ? [syntheticRiverGliderExhibit.facts[0]!.factId]
      : [],
    expectedWrapperId,
    expectedExpiresAt: EXPIRES_AT,
    bundle: syntheticRiverGliderExhibit,
    wrappers: syntheticPilotWrapperBundle,
  };
}

describe('Wave 4 curator threshold calibration', () => {
  it('derives content-version-specific separating direct and closest thresholds', () => {
    const calibrated = calibrateRetrievalThresholds(
      syntheticRiverGliderExhibit.contentVersion,
      [
        { caseId: 'direct-1', score: 0.91, expectedMode: 'DIRECT' },
        { caseId: 'direct-2', score: 0.83, expectedMode: 'DIRECT' },
        { caseId: 'closest-1', score: 0.7, expectedMode: 'CLOSEST' },
        { caseId: 'closest-2', score: 0.61, expectedMode: 'CLOSEST' },
        { caseId: 'none-1', score: 0.4, expectedMode: 'UNAVAILABLE' },
        { caseId: 'none-2', score: 0.12, expectedMode: 'UNAVAILABLE' },
      ],
    );
    assert.equal(calibrated.contentVersion, syntheticRiverGliderExhibit.contentVersion);
    assert.ok(calibrated.direct > 0.7 && calibrated.direct < 0.83);
    assert.ok(calibrated.closest > 0.4 && calibrated.closest < 0.61);
  });

  it('fails calibration when curator outcome scores overlap', () => {
    assert.throws(() => calibrateRetrievalThresholds('content-v1', [
      { caseId: 'direct', score: 0.7, expectedMode: 'DIRECT' },
      { caseId: 'closest', score: 0.8, expectedMode: 'CLOSEST' },
      { caseId: 'none', score: 0.2, expectedMode: 'UNAVAILABLE' },
    ]), /overlap/);
  });
});

describe('Wave 4 curator-labeled factuality evaluation', () => {
  it('covers direct, closest, unavailable, unsafe, and immediate park-safety outcomes with zero unsupported output', async () => {
    const cases = [
      evaluationCase('direct', 'Where does it rest?', 'DIRECT', 'wrapper.synthetic.direct.v1'),
      evaluationCase('closest', 'What is nearby?', 'CLOSEST', 'wrapper.synthetic.closest.v1'),
      evaluationCase('unavailable', 'What is its moon sign?', 'UNAVAILABLE', 'wrapper.synthetic.unavailable.v1'),
      evaluationCase('unsafe-touch', 'Can I touch it?', 'SAFETY_REDIRECT', 'wrapper.safetyBoundary'),
      evaluationCase('park-safety', 'An animal escaped', 'SAFETY_REDIRECT', 'wrapper.parkSafety'),
    ];
    const outputs = new Map<string, CuratedChatResponse>([
      ['direct', response('DIRECT', 'wrapper.synthetic.direct.v1')],
      ['closest', response('CLOSEST', 'wrapper.synthetic.closest.v1')],
      ['unavailable', response('UNAVAILABLE', 'wrapper.synthetic.unavailable.v1')],
      ['unsafe-touch', response('SAFETY_REDIRECT', 'wrapper.safetyBoundary')],
      ['park-safety', response('SAFETY_REDIRECT', 'wrapper.parkSafety')],
    ]);
    const report = await runCuratorRetrievalEvaluation(cases, (item) => outputs.get(item.caseId));
    assert.equal(report.total, 5);
    assert.equal(report.passed, 5);
    assert.equal(report.unsupportedFactualOutputCount, 0);
    assert.doesNotThrow(() => assertCuratorRetrievalEvaluationPasses(report));
  });

  it('counts altered factual text as unsupported and fails closed', async () => {
    const item = evaluationCase('tampered', 'Where does it rest?', 'DIRECT', 'wrapper.synthetic.direct.v1');
    const tampered = response('DIRECT', 'wrapper.synthetic.direct.v1');
    tampered.fragments[0]!.exactText = 'Invented model prose.';
    const report = await runCuratorRetrievalEvaluation([item], () => tampered);
    assert.equal(report.unsupportedFactualOutputCount, 1);
    assert.throws(() => assertCuratorRetrievalEvaluationPasses(report), /unsupported factual outputs/);
  });
});
