import { defineConfig } from '@playwright/experimental-ct-react';

import { COMPANION_CHAT_SUPPORTED_MOBILE_BROWSERS } from './src/companion-chat-accessibility.js';

export default defineConfig({
  testDir: './browser-tests',
  testMatch: /wave-6-accessibility\.spec\.tsx/,
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [['line']],
  use: {
    ctTemplateDir: './playwright',
    headless: true,
    locale: 'en-US',
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  },
  projects: COMPANION_CHAT_SUPPORTED_MOBILE_BROWSERS.map((browser) => ({
    name: browser.id,
    use: {
      browserName: browser.engine,
      viewport: browser.viewport,
      isMobile: true,
      hasTouch: browser.touch,
    },
  })),
});
