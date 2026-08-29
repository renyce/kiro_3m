import type { ReactElement } from 'react';
export interface SupportedMobileBrowser {
    readonly id: 'android-chrome' | 'ios-safari';
    readonly engine: 'chromium' | 'webkit';
    readonly viewport: {
        readonly width: number;
        readonly height: number;
    };
    readonly touch: true;
    readonly assistiveTechnology: 'TalkBack' | 'VoiceOver';
    readonly automationScope: 'ENGINE_EMULATION';
    readonly realDeviceSignoffRequired: true;
}
/**
 * Automated engine coverage. Release signoff still runs TalkBack and VoiceOver
 * on current physical OS/browser versions because emulation cannot hear speech.
 */
export declare const COMPANION_CHAT_SUPPORTED_MOBILE_BROWSERS: readonly (Readonly<{
    id: "android-chrome";
    engine: "chromium";
    viewport: Readonly<{
        width: 412;
        height: 915;
    }>;
    touch: true;
    assistiveTechnology: "TalkBack";
    automationScope: "ENGINE_EMULATION";
    realDeviceSignoffRequired: true;
}> | Readonly<{
    id: "ios-safari";
    engine: "webkit";
    viewport: Readonly<{
        width: 390;
        height: 844;
    }>;
    touch: true;
    assistiveTechnology: "VoiceOver";
    automationScope: "ENGINE_EMULATION";
    realDeviceSignoffRequired: true;
}>)[];
export declare const COMPANION_CHAT_ACCESSIBILITY_CSS = "\n:where(.companion-chat-shell),\n:where(.companion-chat-shell) *,\n:where(.companion-chat-shell) *::before,\n:where(.companion-chat-shell) *::after {\n  box-sizing: border-box;\n}\n\n:where(.companion-chat-shell) {\n  color: #111111;\n  background: #ffffff;\n  color-scheme: light;\n  font-family: system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif;\n  font-size: 1rem;\n  line-height: 1.5;\n  inline-size: min(100%, 48rem);\n  margin-inline: auto;\n  padding: 1rem;\n  overflow-wrap: anywhere;\n}\n\n:where(.companion-chat-shell h1),\n:where(.companion-chat-shell h2),\n:where(.companion-chat-shell legend),\n:where(.companion-chat-shell label) {\n  line-height: 1.25;\n}\n\n:where(.companion-chat-section) {\n  margin-block: 1.5rem;\n}\n\n:where(.companion-chat-fieldset) {\n  min-inline-size: 0;\n  margin-block: 1rem;\n  padding: 0.75rem;\n  border: 2px solid #4b5563;\n}\n\n:where(.companion-chat-control) {\n  min-inline-size: 44px;\n  min-block-size: 44px;\n  margin: 0.25rem;\n  border: 2px solid #174a7e;\n  border-radius: 0.25rem;\n  padding: 0.625rem 0.875rem;\n  color: #ffffff;\n  background: #174a7e;\n  font: inherit;\n  font-weight: 700;\n  text-decoration: none;\n  touch-action: manipulation;\n}\n\n:where(.companion-chat-control[aria-pressed=\"true\"]) {\n  border-color: #111111;\n  color: #111111;\n  background: #f5c542;\n}\n\n:where(.companion-chat-control:disabled) {\n  border-color: #4b5563;\n  color: #111111;\n  background: #e5e7eb;\n  cursor: not-allowed;\n  opacity: 1;\n}\n\n:where(.companion-chat-textarea) {\n  display: block;\n  inline-size: 100%;\n  min-block-size: 7rem;\n  margin-block: 0.5rem;\n  border: 2px solid #374151;\n  border-radius: 0.25rem;\n  padding: 0.75rem;\n  color: #111111;\n  background: #ffffff;\n  font: inherit;\n}\n\n:where(.companion-chat-option) {\n  display: flex;\n  align-items: center;\n  min-block-size: 44px;\n  margin-block: 0.25rem;\n  padding: 0.375rem;\n  gap: 0.75rem;\n  cursor: pointer;\n}\n\n:where(.companion-chat-radio) {\n  inline-size: 1.5rem;\n  block-size: 1.5rem;\n  flex: 0 0 auto;\n  accent-color: #174a7e;\n}\n\n:where(.companion-chat-status) {\n  min-block-size: 2rem;\n  margin-block-start: 1rem;\n  border-inline-start: 0.3rem solid #174a7e;\n  padding: 0.75rem;\n  color: #111111;\n  background: #eef6ff;\n}\n\n:where(.companion-chat-shell button:focus-visible),\n:where(.companion-chat-shell textarea:focus-visible),\n:where(.companion-chat-shell input:focus-visible),\n:where(.companion-chat-shell [tabindex=\"-1\"]:focus-visible) {\n  outline: 3px solid #005fcc;\n  outline-offset: 3px;\n}\n\n@media (max-width: 24rem) {\n  :where(.companion-chat-shell) {\n    padding: 0.75rem;\n  }\n\n  :where(.companion-chat-control) {\n    inline-size: 100%;\n    margin-inline: 0;\n  }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  :where(.companion-chat-shell),\n  :where(.companion-chat-shell) *,\n  :where(.companion-chat-shell) *::before,\n  :where(.companion-chat-shell) *::after {\n    scroll-behavior: auto !important;\n    animation-duration: 0.01ms !important;\n    animation-iteration-count: 1 !important;\n    transition-duration: 0.01ms !important;\n  }\n}\n";
/** Mount once per rendered Companion Chat route. */
export declare function CompanionChatAccessibilityStyles(): ReactElement;
//# sourceMappingURL=companion-chat-accessibility.d.ts.map