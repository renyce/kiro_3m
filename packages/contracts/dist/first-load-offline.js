import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from 'react';
import { CompanionChatAccessibilityStyles } from './companion-chat-accessibility.js';
/** Prevents a partial exhibit from rendering when approved content is absent. */
export function resolveExhibitRouteLoadState(input) {
    if (input.online)
        return Object.freeze({ state: 'LOAD_EXHIBIT' });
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
/** May be hosted by the cached shell or the platform navigation fallback. */
export function FirstLoadOfflineState(props) {
    return (_jsxs(_Fragment, { children: [_jsx(CompanionChatAccessibilityStyles, {}), _jsxs("main", { className: "companion-chat-shell", lang: OFFLINE_COPY.heading.locale, "data-route-state": "uncached-offline", children: [_jsx("h1", { tabIndex: -1, children: OFFLINE_COPY.heading.text }), _jsx("p", { className: "companion-chat-status", role: "status", "aria-live": "polite", children: OFFLINE_COPY.explanation.text }), props.onRetry === undefined ? null : (_jsx("button", { className: "companion-chat-control", type: "button", onClick: props.onRetry, children: OFFLINE_COPY.retry.text }))] })] }));
}
//# sourceMappingURL=first-load-offline.js.map