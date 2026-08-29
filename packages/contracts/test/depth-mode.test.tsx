import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import * as React from 'react';

import {
  ExhibitExperience,
  resolveApprovedDepth,
  selectApprovedFactVariant,
  selectApprovedTechnicalTermDisplay,
  syntheticPilotWrapperBundle,
  syntheticRiverGliderExhibit,
} from '../src/index.js';

describe('Wave 4 explicit content depth', () => {
  it('defaults to GENERAL and enables ENTHUSIAST only from an explicit choice or deliberate deeper request', () => {
    assert.equal(resolveApprovedDepth(), 'GENERAL');
    assert.equal(
      resolveApprovedDepth({ preference: { mode: 'ENTHUSIAST', selectedByGuest: true } }),
      'ENTHUSIAST',
    );
    assert.equal(
      resolveApprovedDepth({ deliberateSensitiveDepthRequest: true }),
      'ENTHUSIAST',
    );

    const fact = syntheticRiverGliderExhibit.facts[0]!;
    assert.equal(selectApprovedFactVariant(fact, 'GENERAL').variant, 'general');
    assert.equal(selectApprovedFactVariant(fact, 'ENTHUSIAST').variant, 'enthusiast');
  });

  it('omits technical terms without a complete approved plain-language display', () => {
    assert.equal(
      selectApprovedTechnicalTermDisplay({
        termId: 'term.crepuscular.v1',
        locale: 'en',
        status: 'APPROVED',
      }),
      undefined,
    );
    assert.equal(
      selectApprovedTechnicalTermDisplay({
        termId: 'term.crepuscular.v1',
        locale: 'en',
        status: 'APPROVED',
        displayWithPlainLanguageExplanation: {
          key: 'term.crepuscular.explained',
          locale: 'en',
          text: 'Crepuscular means most active around dawn and dusk.',
        },
      })?.text,
      'Crepuscular means most active around dawn and dusk.',
    );
  });

  it('renders GENERAL by default and only renders the approved ENTHUSIAST variant when selected', () => {
    const common = {
      bundle: syntheticRiverGliderExhibit,
      wrappers: syntheticPilotWrapperBundle,
      sessionExpiresAt: '2026-01-17T00:00:00Z',
      now: new Date('2026-01-16T00:00:00Z'),
      onAnswer: () => undefined,
      onAsk: () => undefined,
    };
    const general = renderToStaticMarkup(<ExhibitExperience {...common} />);
    assert.match(general, /rest in reed shelters/);
    assert.doesNotMatch(general, /crepuscular/);

    const enthusiast = renderToStaticMarkup(
      <ExhibitExperience {...common} depth="ENTHUSIAST" />,
    );
    assert.match(enthusiast, /crepuscular, which means/);
    assert.match(enthusiast, /which setting would help you recharge/);
  });
});
