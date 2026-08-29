import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from 'react';
import { CompanionChatAccessibilityStyles } from './companion-chat-accessibility.js';
/** Reads only browser storage; it never attempts device or cross-browser identification. */
export class SessionEntryRecoveryService {
    sessions;
    storage;
    #pendingAccess;
    constructor(sessions, storage) {
        this.sessions = sessions;
        this.storage = storage;
    }
    async enter() {
        const condition = await this.safeCondition();
        if (condition !== 'AVAILABLE') {
            return Object.freeze({ state: 'NEW_GUEST_REQUIRED', reason: condition });
        }
        let locator;
        try {
            locator = await this.storage.readLocator();
        }
        catch {
            return Object.freeze({ state: 'NEW_GUEST_REQUIRED', reason: 'UNAVAILABLE' });
        }
        const access = await this.sessions.resumeOrCreate(locator);
        if (locator !== access.locator) {
            try {
                await this.storage.writeLocator(access.locator);
            }
            catch {
                this.#pendingAccess = access;
                return Object.freeze({ state: 'NEW_GUEST_REQUIRED', reason: 'UNAVAILABLE' });
            }
        }
        return Object.freeze({ state: 'READY', access });
    }
    /** Starts anonymously without requiring or attempting social login. */
    async continueWithNewGuest() {
        const access = this.#pendingAccess ?? await this.sessions.resumeOrCreate();
        this.#pendingAccess = undefined;
        try {
            if ((await this.safeCondition()) === 'AVAILABLE') {
                await this.storage.writeLocator(access.locator);
            }
        }
        catch {
            // Storage-less sessions remain usable for the current page lifetime.
        }
        return access;
    }
    async safeCondition() {
        try {
            return await this.storage.condition();
        }
        catch {
            return 'UNAVAILABLE';
        }
    }
}
const RECOVERY_COPY = Object.freeze({
    heading: { key: 'entry.recovery.heading', locale: 'en', text: 'Start a new guest visit' },
    limitation: {
        key: 'entry.recovery.limitation',
        locale: 'en',
        text: 'This browser cannot restore the previous profile automatically because its saved session is unavailable or isolated. We do not fingerprint this device.',
    },
    action: { key: 'entry.recovery.continue', locale: 'en', text: 'Continue as a new guest' },
});
export function EntryRecoveryNotice(props) {
    return (_jsxs(_Fragment, { children: [_jsx(CompanionChatAccessibilityStyles, {}), _jsx("main", { className: "companion-chat-shell", "data-recovery-reason": props.reason, children: _jsxs("section", { className: "companion-chat-section", "aria-labelledby": "entry-recovery-heading", children: [_jsx("h1", { id: "entry-recovery-heading", tabIndex: -1, lang: RECOVERY_COPY.heading.locale, children: RECOVERY_COPY.heading.text }), _jsx("p", { lang: RECOVERY_COPY.limitation.locale, children: RECOVERY_COPY.limitation.text }), _jsx("button", { className: "companion-chat-control", type: "button", onClick: props.onContinue, children: RECOVERY_COPY.action.text })] }) })] }));
}
//# sourceMappingURL=entry-recovery.js.map