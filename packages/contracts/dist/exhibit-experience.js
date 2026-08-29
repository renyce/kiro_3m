import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from 'react';
import { useEffect, useRef, useState, useSyncExternalStore, } from 'react';
import { CompanionChatAccessibilityStyles } from './companion-chat-accessibility.js';
import { ChatWrapperBundleSchema, ExhibitContentBundleSchema, } from './companion-chat.js';
import { CompanionChatStatusRegion, blocksChatInput, } from './companion-chat-ui-state.js';
import { selectApprovedFactVariant, selectApprovedQuestionPrompt, } from './depth-mode.js';
const UI_COPY = Object.freeze({
    learningHeading: { key: 'exhibit.learning.heading', locale: 'en', text: 'Meet this animal' },
    questionHeading: { key: 'exhibit.question.heading', locale: 'en', text: 'Choose what fits you' },
    depthLegend: { key: 'exhibit.depth.legend', locale: 'en', text: 'Choose detail level' },
    depthGeneral: { key: 'exhibit.depth.general', locale: 'en', text: 'General' },
    depthEnthusiast: { key: 'exhibit.depth.enthusiast', locale: 'en', text: 'Enthusiast' },
    chatHeading: { key: 'exhibit.chat.heading', locale: 'en', text: 'Ask about this animal' },
    chatLabel: { key: 'exhibit.chat.questionLabel', locale: 'en', text: 'Your question' },
    chatAction: { key: 'exhibit.chat.submit', locale: 'en', text: 'Ask' },
    unavailableHeading: { key: 'exhibit.unavailable.heading', locale: 'en', text: 'Content unavailable' },
    unavailableBody: {
        key: 'exhibit.unavailable.body',
        locale: 'en',
        text: 'This exhibit’s verified content is not available right now. Please ask nearby park staff.',
    },
    expiredHeading: { key: 'session.expired.heading', locale: 'en', text: 'Session ended' },
    expiredBody: {
        key: 'session.expired.body',
        locale: 'en',
        text: 'This 48-hour guest session has ended. Its chat, profile, and trail are no longer available.',
    },
});
function ContentUnavailable() {
    return (_jsxs(_Fragment, { children: [_jsx(CompanionChatAccessibilityStyles, {}), _jsxs("main", { className: "companion-chat-shell", lang: UI_COPY.unavailableHeading.locale, "data-route-state": "content-unavailable", children: [_jsx("h1", { tabIndex: -1, "data-locale-key": UI_COPY.unavailableHeading.key, children: UI_COPY.unavailableHeading.text }), _jsx("p", { className: "companion-chat-status", role: "status", "aria-live": "polite", "data-locale-key": UI_COPY.unavailableBody.key, children: UI_COPY.unavailableBody.text })] })] }));
}
function SessionExpired(props = {}) {
    return (_jsxs(_Fragment, { children: [_jsx(CompanionChatAccessibilityStyles, {}), _jsxs("main", { className: "companion-chat-shell", lang: UI_COPY.expiredHeading.locale, "data-route-state": "session-expired", children: [_jsx("h1", { ref: props.headingRef, tabIndex: -1, "data-locale-key": UI_COPY.expiredHeading.key, children: UI_COPY.expiredHeading.text }), _jsx("p", { className: "companion-chat-status", role: "status", "aria-live": "assertive", "aria-atomic": "true", "data-locale-key": UI_COPY.expiredBody.key, children: UI_COPY.expiredBody.text })] })] }));
}
function selectedChatState(props) {
    if (props.chatState !== undefined)
        return props.chatState;
    if (props.response !== undefined && props.expectedResponseWrapperId !== undefined) {
        return Object.freeze({
            state: 'ANSWER',
            response: props.response,
            expectedWrapperId: props.expectedResponseWrapperId,
        });
    }
    if (props.response !== undefined)
        return Object.freeze({ state: 'CONTENT_UNAVAILABLE' });
    return Object.freeze({ state: 'IDLE' });
}
/** Renders only approved bundle records and provenance-gated chat responses. */
export function ExhibitExperience(props) {
    const [question, setQuestion] = useState('');
    const [localDepth, setLocalDepth] = useState('GENERAL');
    const depth = props.depth ?? localDepth;
    const chatState = selectedChatState(props);
    const sessionExpiry = Date.parse(props.sessionExpiresAt);
    if (!Number.isFinite(sessionExpiry) ||
        props.now.getTime() >= sessionExpiry ||
        chatState.state === 'SESSION_EXPIRED') {
        return _jsx(SessionExpired, {});
    }
    const parsedBundle = ExhibitContentBundleSchema.safeParse(props.bundle);
    const parsedWrappers = ChatWrapperBundleSchema.safeParse(props.wrappers);
    if (!parsedBundle.success || !parsedWrappers.success)
        return _jsx(ContentUnavailable, {});
    const bundle = parsedBundle.data;
    const wrappers = parsedWrappers.data;
    const leadFact = bundle.facts.find((fact) => fact.factId === bundle.leadFactId);
    const behavioralQuestion = bundle.behavioralQuestion;
    if (bundle.status !== 'APPROVED' ||
        bundle.retiredAt !== undefined ||
        leadFact?.status !== 'APPROVED' ||
        behavioralQuestion.status !== 'APPROVED' ||
        behavioralQuestion.learningFactId !== leadFact.factId ||
        bundle.locale !== 'en') {
        return _jsx(ContentUnavailable, {});
    }
    const leadDisplay = selectApprovedFactVariant(leadFact, depth).text;
    const promptDisplay = selectApprovedQuestionPrompt(behavioralQuestion, depth);
    const inputBlocked = blocksChatInput(chatState);
    const selectDepth = (selected) => {
        setLocalDepth(selected);
        props.onDepthChange?.(selected);
    };
    const submitQuestion = (event) => {
        event.preventDefault();
        if (inputBlocked)
            return;
        const normalized = question.normalize('NFKC').replace(/\s+/gu, ' ').trim();
        if (normalized.length > 0)
            props.onAsk(normalized, depth);
    };
    return (_jsxs(_Fragment, { children: [_jsx(CompanionChatAccessibilityStyles, {}), _jsxs("main", { className: "companion-chat-shell", lang: bundle.locale, children: [_jsx("header", { children: _jsx("h1", { children: bundle.commonName.text }) }), _jsxs("fieldset", { className: "companion-chat-fieldset", children: [_jsx("legend", { "data-locale-key": UI_COPY.depthLegend.key, children: UI_COPY.depthLegend.text }), _jsx("button", { className: "companion-chat-control", type: "button", "aria-pressed": depth === 'GENERAL', "data-locale-key": UI_COPY.depthGeneral.key, onClick: () => selectDepth('GENERAL'), children: UI_COPY.depthGeneral.text }), _jsx("button", { className: "companion-chat-control", type: "button", "aria-pressed": depth === 'ENTHUSIAST', "data-locale-key": UI_COPY.depthEnthusiast.key, onClick: () => selectDepth('ENTHUSIAST'), children: UI_COPY.depthEnthusiast.text })] }), _jsxs("section", { className: "companion-chat-section", "aria-labelledby": "learning-heading", children: [_jsx("h2", { id: "learning-heading", children: UI_COPY.learningHeading.text }), _jsx("p", { "data-locale-key": leadDisplay.key, children: leadDisplay.text })] }), _jsxs("section", { className: "companion-chat-section", "aria-labelledby": "behavior-question-heading", children: [_jsx("h2", { id: "behavior-question-heading", children: UI_COPY.questionHeading.text }), _jsxs("fieldset", { className: "companion-chat-fieldset", children: [_jsx("legend", { "data-locale-key": promptDisplay.key, children: promptDisplay.text }), behavioralQuestion.options.map((option) => (_jsxs("label", { className: "companion-chat-option", children: [_jsx("input", { className: "companion-chat-radio", type: "radio", name: behavioralQuestion.questionId, value: option.optionId, checked: props.savedAnswer?.questionId === behavioralQuestion.questionId && props.savedAnswer.optionId === option.optionId, onChange: () => props.onAnswer({
                                                    questionId: behavioralQuestion.questionId,
                                                    optionId: option.optionId,
                                                    traitMappingVersion: behavioralQuestion.traitMappingVersion,
                                                }) }), _jsx("span", { "data-locale-key": option.label.key, children: option.label.text })] }, option.optionId)))] })] }), _jsxs("section", { className: "companion-chat-section", "aria-labelledby": "chat-heading", children: [_jsx("h2", { id: "chat-heading", children: UI_COPY.chatHeading.text }), _jsxs("form", { className: "companion-chat-form", onSubmit: submitQuestion, children: [_jsx("label", { htmlFor: "companion-chat-question", children: UI_COPY.chatLabel.text }), _jsx("textarea", { className: "companion-chat-textarea", id: "companion-chat-question", name: "question", "aria-describedby": "companion-chat-status", maxLength: 500, value: question, disabled: inputBlocked, onChange: (event) => setQuestion(event.currentTarget.value) }), _jsx("button", { className: "companion-chat-control", type: "submit", disabled: inputBlocked, children: UI_COPY.chatAction.text })] }), _jsx(CompanionChatStatusRegion, { state: chatState, bundle: bundle, wrappers: wrappers, expectedExpiresAt: props.sessionExpiresAt, ...(props.onRetry === undefined ? {} : { onRetry: props.onRetry }) })] })] })] }));
}
/** Mounted route composition that transitions and starts cleanup at the cutoff. */
export function ExpiringExhibitExperience(props) {
    const { expiryController, ...experienceProps } = props;
    const expiryState = useSyncExternalStore(expiryController.subscribe, expiryController.getSnapshot, expiryController.getSnapshot);
    const expiredHeadingRef = useRef(null);
    useEffect(() => expiryController.start(), [expiryController]);
    useEffect(() => {
        if (expiryState === 'EXPIRED')
            expiredHeadingRef.current?.focus();
    }, [expiryState]);
    if (expiryState === 'EXPIRED') {
        return _jsx(SessionExpired, { headingRef: expiredHeadingRef });
    }
    return _jsx(ExhibitExperience, { ...experienceProps });
}
//# sourceMappingURL=exhibit-experience.js.map