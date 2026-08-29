import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  ExhibitExperience,
  assertCompanionRuntimeCapabilities,
  assertImmediateGuestContinuation,
  auditCompanionRuntimeCapabilities,
  resolveExhibitRouteLoadState,
  syntheticPilotWrapperBundle,
  syntheticRiverGliderExhibit,
  type InstagramOAuthOutcome,
} from '../src/index.js';

describe('Wave 4 excluded capability guards', () => {
  it('guards the actual runtime dependencies and a text-only guest exhibit journey', async () => {
    const packageJson = JSON.parse(
      await readFile(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { dependencies?: Record<string, string> };
    const markup = renderToStaticMarkup(
      <ExhibitExperience
        bundle={syntheticRiverGliderExhibit}
        wrappers={syntheticPilotWrapperBundle}
        sessionExpiresAt="2026-01-17T00:00:00Z"
        now={new Date('2026-01-16T00:00:00Z')}
        onAnswer={() => undefined}
        onAsk={() => undefined}
      />,
    );
    const exposedControlIds = [...markup.matchAll(/(?:id|name)="([^"]+)"/gu)].map((match) => match[1]!);
    assert.doesNotThrow(() => assertCompanionRuntimeCapabilities({
      runtimeDependencies: packageJson.dependencies ?? {},
      requiredCapabilities: ['javascript', 'text-input'],
      requestedPermissions: [],
      exposedControlIds,
    }));
    assert.doesNotMatch(markup, /voice|speech|microphone|camera/iu);
    assert.equal(
      resolveExhibitRouteLoadState({ online: false, hasCachedApprovedContent: true }).state,
      'LOAD_CACHED_EXHIBIT',
    );
  });

  it('detects Polly, voice controls, camera permission, installation, and social-login prerequisites', () => {
    const result = auditCompanionRuntimeCapabilities({
      runtimeDependencies: { '@aws-sdk/client-polly': '3.0.0' },
      requiredCapabilities: ['pwa-install', 'social-login'],
      requestedPermissions: ['camera'],
      exposedControlIds: ['play-voice-answer'],
    });
    assert.equal(result.compliant, false);
    assert.equal(result.violations.length, 5);
  });

  it('requires every failed Instagram path to preserve the same guest session immediately', () => {
    const reasons: Extract<InstagramOAuthOutcome, { linked: false }>['reason'][] = [
      'DISABLED',
      'ACCOUNT_INELIGIBLE',
      'PROVIDER_UNAVAILABLE',
      'DENIED',
      'CALLBACK_INVALID',
      'PROVIDER_FAILURE',
      'SCOPE_MISMATCH',
      'SESSION_EXPIRED',
    ];
    for (const reason of reasons) {
      const outcome: InstagramOAuthOutcome = {
        linked: false,
        sessionId: 'guest-session-1',
        continueAsGuest: true,
        reason,
      };
      assert.doesNotThrow(() => assertImmediateGuestContinuation(outcome, 'guest-session-1'));
    }
  });
});
