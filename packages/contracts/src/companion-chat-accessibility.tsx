import * as React from 'react';
import type { ReactElement } from 'react';

export interface SupportedMobileBrowser {
  readonly id: 'android-chrome' | 'ios-safari';
  readonly engine: 'chromium' | 'webkit';
  readonly viewport: { readonly width: number; readonly height: number };
  readonly touch: true;
  readonly assistiveTechnology: 'TalkBack' | 'VoiceOver';
  readonly automationScope: 'ENGINE_EMULATION';
  readonly realDeviceSignoffRequired: true;
}

/**
 * Automated engine coverage. Release signoff still runs TalkBack and VoiceOver
 * on current physical OS/browser versions because emulation cannot hear speech.
 */
export const COMPANION_CHAT_SUPPORTED_MOBILE_BROWSERS = Object.freeze([
  Object.freeze({
    id: 'android-chrome',
    engine: 'chromium',
    viewport: Object.freeze({ width: 412, height: 915 }),
    touch: true,
    assistiveTechnology: 'TalkBack',
    automationScope: 'ENGINE_EMULATION',
    realDeviceSignoffRequired: true,
  }),
  Object.freeze({
    id: 'ios-safari',
    engine: 'webkit',
    viewport: Object.freeze({ width: 390, height: 844 }),
    touch: true,
    assistiveTechnology: 'VoiceOver',
    automationScope: 'ENGINE_EMULATION',
    realDeviceSignoffRequired: true,
  }),
] satisfies SupportedMobileBrowser[]);

export const COMPANION_CHAT_ACCESSIBILITY_CSS = `
:where(.companion-chat-shell),
:where(.companion-chat-shell) *,
:where(.companion-chat-shell) *::before,
:where(.companion-chat-shell) *::after {
  box-sizing: border-box;
}

:where(.companion-chat-shell) {
  color: #111111;
  background: #ffffff;
  color-scheme: light;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 1rem;
  line-height: 1.5;
  inline-size: min(100%, 48rem);
  margin-inline: auto;
  padding: 1rem;
  overflow-wrap: anywhere;
}

:where(.companion-chat-shell h1),
:where(.companion-chat-shell h2),
:where(.companion-chat-shell legend),
:where(.companion-chat-shell label) {
  line-height: 1.25;
}

:where(.companion-chat-section) {
  margin-block: 1.5rem;
}

:where(.companion-chat-fieldset) {
  min-inline-size: 0;
  margin-block: 1rem;
  padding: 0.75rem;
  border: 2px solid #4b5563;
}

:where(.companion-chat-control) {
  min-inline-size: 44px;
  min-block-size: 44px;
  margin: 0.25rem;
  border: 2px solid #174a7e;
  border-radius: 0.25rem;
  padding: 0.625rem 0.875rem;
  color: #ffffff;
  background: #174a7e;
  font: inherit;
  font-weight: 700;
  text-decoration: none;
  touch-action: manipulation;
}

:where(.companion-chat-control[aria-pressed="true"]) {
  border-color: #111111;
  color: #111111;
  background: #f5c542;
}

:where(.companion-chat-control:disabled) {
  border-color: #4b5563;
  color: #111111;
  background: #e5e7eb;
  cursor: not-allowed;
  opacity: 1;
}

:where(.companion-chat-textarea) {
  display: block;
  inline-size: 100%;
  min-block-size: 7rem;
  margin-block: 0.5rem;
  border: 2px solid #374151;
  border-radius: 0.25rem;
  padding: 0.75rem;
  color: #111111;
  background: #ffffff;
  font: inherit;
}

:where(.companion-chat-option) {
  display: flex;
  align-items: center;
  min-block-size: 44px;
  margin-block: 0.25rem;
  padding: 0.375rem;
  gap: 0.75rem;
  cursor: pointer;
}

:where(.companion-chat-radio) {
  inline-size: 1.5rem;
  block-size: 1.5rem;
  flex: 0 0 auto;
  accent-color: #174a7e;
}

:where(.companion-chat-status) {
  min-block-size: 2rem;
  margin-block-start: 1rem;
  border-inline-start: 0.3rem solid #174a7e;
  padding: 0.75rem;
  color: #111111;
  background: #eef6ff;
}

:where(.companion-chat-shell button:focus-visible),
:where(.companion-chat-shell textarea:focus-visible),
:where(.companion-chat-shell input:focus-visible),
:where(.companion-chat-shell [tabindex="-1"]:focus-visible) {
  outline: 3px solid #005fcc;
  outline-offset: 3px;
}

@media (max-width: 24rem) {
  :where(.companion-chat-shell) {
    padding: 0.75rem;
  }

  :where(.companion-chat-control) {
    inline-size: 100%;
    margin-inline: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  :where(.companion-chat-shell),
  :where(.companion-chat-shell) *,
  :where(.companion-chat-shell) *::before,
  :where(.companion-chat-shell) *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

/** Mount once per rendered Companion Chat route. */
export function CompanionChatAccessibilityStyles(): ReactElement {
  return (
    <style data-companion-chat-accessibility="wcag-2.2-aa">
      {COMPANION_CHAT_ACCESSIBILITY_CSS}
    </style>
  );
}
