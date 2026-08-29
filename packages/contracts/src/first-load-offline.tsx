import * as React from 'react';
import type { ReactElement } from 'react';

import { CompanionChatAccessibilityStyles } from './companion-chat-accessibility.js';

export type ExhibitRouteLoadState =
  | { readonly state: 'LOAD_EXHIBIT' }
  | { readonly state: 'LOAD_CACHED_EXHIBIT' }
  | { readonly state: 'UNCACHED_OFFLINE' };

/** Prevents a partial exhibit from rendering when approved content is absent. */
export function resolveExhibitRouteLoadState(input: {
  readonly online: boolean;
  readonly hasCachedApprovedContent: boolean;
}): ExhibitRouteLoadState {
  if (input.online) return Object.freeze({ state: 'LOAD_EXHIBIT' });
  if (input.hasCachedApprovedContent) {
    return Object.freeze({ state: 'LOAD_CACHED_EXHIBIT' });
  }
  return Object.freeze({ state: 'UNCACHED_OFFLINE' });
}

const OFFLINE_COPY = Object.freeze({
  heading: {
    key: 'offline.firstLoad.heading',
    locale: 'en',
    text: 'First-time loading is unavailable offline',
  },
  explanation: {
    key: 'offline.firstLoad.explanation',
    locale: 'en',
    text: 'This animal experience has not been saved on this device. First-time loading cannot be guaranteed without a connection, so no incomplete exhibit content is shown.',
  },
  retry: {
    key: 'offline.firstLoad.retry',
    locale: 'en',
    text: 'Reconnect and try again',
  },
});

export interface FirstLoadOfflineStateProps {
  readonly onRetry?: () => void;
}

/** May be hosted by the cached shell or the platform navigation fallback. */
export function FirstLoadOfflineState(props: FirstLoadOfflineStateProps): ReactElement {
  return (
    <>
      <CompanionChatAccessibilityStyles />
      <main className="companion-chat-shell" lang={OFFLINE_COPY.heading.locale} data-route-state="uncached-offline">
        <h1 tabIndex={-1}>{OFFLINE_COPY.heading.text}</h1>
        <p className="companion-chat-status" role="status" aria-live="polite">{OFFLINE_COPY.explanation.text}</p>
        {props.onRetry === undefined ? null : (
          <button className="companion-chat-control" type="button" onClick={props.onRetry}>{OFFLINE_COPY.retry.text}</button>
        )}
      </main>
    </>
  );
}
