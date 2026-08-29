import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from 'react';
import { ChatOrchestrationError, enforceCuratedResponseProvenance, } from './chat-orchestration.js';
import { OfflineSynchronizationError } from './offline-sync.js';
import { SessionExpiredError } from './session.js';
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
});
export function resolveCompanionChatUiError(error) {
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
export function blocksChatInput(state) {
    return state.state === 'RATE_LIMITED' || state.state === 'SYNCING' || state.state === 'SESSION_EXPIRED';
}
function StatusMessage(props) {
    return (_jsxs(_Fragment, { children: [_jsx("p", { "data-locale-key": props.copy.key, children: props.copy.text }), props.onRetry === undefined ? null : (_jsx("button", { className: "companion-chat-control", type: "button", "data-locale-key": STATUS_COPY.retry.key, onClick: props.onRetry, children: STATUS_COPY.retry.text }))] }));
}
/**
 * Announced chat state that renders factual text only after deterministic
 * provenance validation. Operational failures use fixed locale-keyed copy and
 * never display exception messages, prompts, or provider output.
 */
export function CompanionChatStatusRegion(props) {
    let content = null;
    if (props.state.state === 'ANSWER') {
        try {
            const response = enforceCuratedResponseProvenance({
                response: props.state.response,
                bundle: props.bundle,
                wrappers: props.wrappers,
                expectedExpiresAt: props.expectedExpiresAt,
                expectedWrapperId: props.state.expectedWrapperId,
            });
            const wrapper = props.wrappers.wrappers.find((candidate) => candidate.wrapperId === response.wrapperId);
            content = (_jsxs(_Fragment, { children: [wrapper === undefined ? null : (_jsx("p", { "data-locale-key": wrapper.text.key, children: wrapper.text.text })), response.fragments.map((fragment) => (_jsx("p", { "data-locale-key": fragment.textKey, children: fragment.exactText }, `${fragment.factId}:${fragment.variant}`)))] }));
        }
        catch {
            content = _jsx(StatusMessage, { copy: STATUS_COPY.contentUnavailable });
        }
    }
    else if (props.state.state === 'CONTENT_UNAVAILABLE') {
        content = _jsx(StatusMessage, { copy: STATUS_COPY.contentUnavailable });
    }
    else if (props.state.state === 'RATE_LIMITED') {
        content = _jsx(StatusMessage, { copy: STATUS_COPY.rateLimited, onRetry: props.onRetry });
    }
    else if (props.state.state === 'RETRYABLE_FAILURE') {
        content = _jsx(StatusMessage, { copy: STATUS_COPY.retryableFailure, onRetry: props.onRetry });
    }
    else if (props.state.state === 'SYNCING') {
        content = _jsx(StatusMessage, { copy: STATUS_COPY.syncing });
    }
    else if (props.state.state === 'SYNCED') {
        content = _jsx(StatusMessage, { copy: STATUS_COPY.synced });
    }
    else if (props.state.state === 'SYNC_FAILED') {
        content = _jsx(StatusMessage, { copy: STATUS_COPY.syncFailed, onRetry: props.onRetry });
    }
    else if (props.state.state === 'SESSION_EXPIRED') {
        content = _jsx(StatusMessage, { copy: STATUS_COPY.sessionExpired });
    }
    return (_jsx("div", { id: "companion-chat-status", className: "companion-chat-status", role: "status", "aria-live": props.state.state === 'SESSION_EXPIRED' ? 'assertive' : 'polite', "aria-atomic": "true", "data-chat-state": props.state.state.toLowerCase(), children: content }));
}
//# sourceMappingURL=companion-chat-ui-state.js.map