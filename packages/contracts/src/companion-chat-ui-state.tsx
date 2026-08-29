import * as React from 'react';
import type { ReactElement } from 'react';

import type {
  ChatWrapperBundle,
  CuratedChatResponse,
  ExhibitContentBundle,
  LocalizedText,
} from './companion-chat.js';
import {
  ChatOrchestrationError,
  enforceCuratedResponseProvenance,
} from './chat-orchestration.js';
import { OfflineSynchronizationError } from './offline-sync.js';
import { SessionExpiredError } from './session.js';

export type CompanionChatUiState =
  | { readonly state: 'IDLE' }
  | {
      readonly state: 'ANSWER';
      readonly response: CuratedChatResponse;
      readonly expectedWrapperId: string;
    }
  | { readonly state: 'CONTENT_UNAVAILABLE' }
  | { readonly state: 'RATE_LIMITED' }
  | { readonly state: 'RETRYABLE_FAILURE' }
  | { readonly state: 'SYNCING' }
  | { readonly state: 'SYNCED'; readonly synchronizedEventCount: number }
  | { readonly state: 'SYNC_FAILED' }
  | { readonly state: 'SESSION_EXPIRED' };

const STATUS_COPY = Object.freeze({
  contentUnavailable: {
    key: 'chat.status.contentUnavailable',
    locale: 'en',
    text: 'Content unavailable. Verified content is not available right now. Try an approved topic or ask nearby park staff.',
  },
  rateLimited: {
    key: 'chat.status.rateLimited',
    locale: 'en',
    text: 'There are many questions right now. Please wait and try again. Cached approved content remains available.',
  },
  retryableFailure: {
    key: 'chat.status.retryableFailure',
    locale: 'en',
    text: 'The question could not be completed. Please try again. Cached approved content remains available.',
  },
  syncing: {
    key: 'chat.status.syncing',
    locale: 'en',
    text: 'Synchronizing saved activity…',
  },
  synced: {
    key: 'chat.status.synced',
    locale: 'en',
    text: 'Saved activity is synchronized.',
  },
  syncFailed: {
    key: 'chat.status.syncFailed',
    locale: 'en',
    text: 'Saved activity could not be synchronized. It remains queued on this device while the session is active.',
  },
  sessionExpired: {
    key: 'chat.status.sessionExpired',
    locale: 'en',
    text: 'This 48-hour guest session has ended. Its chat, profile, and trail are no longer available.',
  },
  retry: {
    key: 'chat.status.retry',
    locale: 'en',
    text: 'Try again',
  },
} as const);

export function resolveCompanionChatUiError(error: unknown): CompanionChatUiState {
  if (error instanceof SessionExpiredError) {
    return Object.freeze({ state: 'SESSION_EXPIRED' });
  }
  if (error instanceof OfflineSynchronizationError) {
    return Object.freeze({
      state: error.issue === 'SESSION_EXPIRED' ? 'SESSION_EXPIRED' : 'SYNC_FAILED',
    });
  }
  if (error instanceof ChatOrchestrationError) {
    if (error.issue === 'RATE_LIMITED') {
      return Object.freeze({ state: 'RATE_LIMITED' });
    }
    return Object.freeze({ state: 'CONTENT_UNAVAILABLE' });
  }
  return Object.freeze({ state: 'RETRYABLE_FAILURE' });
}

export function blocksChatInput(state: CompanionChatUiState): boolean {
  return state.state === 'RATE_LIMITED' || state.state === 'SYNCING' || state.state === 'SESSION_EXPIRED';
}

function StatusMessage(props: {
  readonly copy: LocalizedText;
  readonly onRetry?: (() => void) | undefined;
}): ReactElement {
  return (
    <>
      <p data-locale-key={props.copy.key}>{props.copy.text}</p>
      {props.onRetry === undefined ? null : (
        <button
          className="companion-chat-control"
          type="button"
          data-locale-key={STATUS_COPY.retry.key}
          onClick={props.onRetry}
        >
          {STATUS_COPY.retry.text}
        </button>
      )}
    </>
  );
}

export interface CompanionChatStatusRegionProps {
  readonly state: CompanionChatUiState;
  readonly bundle: ExhibitContentBundle;
  readonly wrappers: ChatWrapperBundle;
  readonly expectedExpiresAt: string;
  readonly onRetry?: (() => void) | undefined;
}

/**
 * Announced chat state that renders factual text only after deterministic
 * provenance validation. Operational failures use fixed locale-keyed copy and
 * never display exception messages, prompts, or provider output.
 */
export function CompanionChatStatusRegion(
  props: CompanionChatStatusRegionProps,
): ReactElement {
  let content: ReactElement | null = null;

  if (props.state.state === 'ANSWER') {
    try {
      const response = enforceCuratedResponseProvenance({
        response: props.state.response,
        bundle: props.bundle,
        wrappers: props.wrappers,
        expectedExpiresAt: props.expectedExpiresAt,
        expectedWrapperId: props.state.expectedWrapperId,
      });
      const wrapper = props.wrappers.wrappers.find(
        (candidate) => candidate.wrapperId === response.wrapperId,
      );
      content = (
        <>
          {wrapper === undefined ? null : (
            <p data-locale-key={wrapper.text.key}>{wrapper.text.text}</p>
          )}
          {response.fragments.map((fragment) => (
            <p
              key={`${fragment.factId}:${fragment.variant}`}
              data-locale-key={fragment.textKey}
            >
              {fragment.exactText}
            </p>
          ))}
        </>
      );
    } catch {
      content = <StatusMessage copy={STATUS_COPY.contentUnavailable} />;
    }
  } else if (props.state.state === 'CONTENT_UNAVAILABLE') {
    content = <StatusMessage copy={STATUS_COPY.contentUnavailable} />;
  } else if (props.state.state === 'RATE_LIMITED') {
    content = <StatusMessage copy={STATUS_COPY.rateLimited} onRetry={props.onRetry} />;
  } else if (props.state.state === 'RETRYABLE_FAILURE') {
    content = <StatusMessage copy={STATUS_COPY.retryableFailure} onRetry={props.onRetry} />;
  } else if (props.state.state === 'SYNCING') {
    content = <StatusMessage copy={STATUS_COPY.syncing} />;
  } else if (props.state.state === 'SYNCED') {
    content = <StatusMessage copy={STATUS_COPY.synced} />;
  } else if (props.state.state === 'SYNC_FAILED') {
    content = <StatusMessage copy={STATUS_COPY.syncFailed} onRetry={props.onRetry} />;
  } else if (props.state.state === 'SESSION_EXPIRED') {
    content = <StatusMessage copy={STATUS_COPY.sessionExpired} />;
  }

  return (
    <div
      id="companion-chat-status"
      className="companion-chat-status"
      role="status"
      aria-live={props.state.state === 'SESSION_EXPIRED' ? 'assertive' : 'polite'}
      aria-atomic="true"
      data-chat-state={props.state.state.toLowerCase()}
    >
      {content}
    </div>
  );
}
