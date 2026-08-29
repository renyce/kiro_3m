import * as React from 'react';
import type { ReactElement } from 'react';

import { CompanionChatAccessibilityStyles } from './companion-chat-accessibility.js';

import type {
  AnonymousSessionAccess,
  AnonymousSessionService,
} from './session.js';

export type BrowserStorageCondition =
  | 'AVAILABLE'
  | 'CLEARED'
  | 'UNAVAILABLE'
  | 'PRIVATE_ISOLATED';

export interface RecoverableBrowserSessionStore {
  condition(): Promise<BrowserStorageCondition>;
  readLocator(): Promise<string | undefined>;
  writeLocator(locator: string): Promise<void>;
}

export type SessionEntryResult =
  | {
      readonly state: 'READY';
      readonly access: AnonymousSessionAccess;
    }
  | {
      readonly state: 'NEW_GUEST_REQUIRED';
      readonly reason: Exclude<BrowserStorageCondition, 'AVAILABLE'>;
    };

/** Reads only browser storage; it never attempts device or cross-browser identification. */
export class SessionEntryRecoveryService {
  #pendingAccess: AnonymousSessionAccess | undefined;

  constructor(
    private readonly sessions: AnonymousSessionService,
    private readonly storage: RecoverableBrowserSessionStore,
  ) {}

  async enter(): Promise<SessionEntryResult> {
    const condition = await this.safeCondition();
    if (condition !== 'AVAILABLE') {
      return Object.freeze({ state: 'NEW_GUEST_REQUIRED', reason: condition });
    }

    let locator: string | undefined;
    try {
      locator = await this.storage.readLocator();
    } catch {
      return Object.freeze({ state: 'NEW_GUEST_REQUIRED', reason: 'UNAVAILABLE' });
    }
    const access = await this.sessions.resumeOrCreate(locator);
    if (locator !== access.locator) {
      try {
        await this.storage.writeLocator(access.locator);
      } catch {
        this.#pendingAccess = access;
        return Object.freeze({ state: 'NEW_GUEST_REQUIRED', reason: 'UNAVAILABLE' });
      }
    }
    return Object.freeze({ state: 'READY', access });
  }

  /** Starts anonymously without requiring or attempting social login. */
  async continueWithNewGuest(): Promise<AnonymousSessionAccess> {
    const access = this.#pendingAccess ?? await this.sessions.resumeOrCreate();
    this.#pendingAccess = undefined;
    try {
      if ((await this.safeCondition()) === 'AVAILABLE') {
        await this.storage.writeLocator(access.locator);
      }
    } catch {
      // Storage-less sessions remain usable for the current page lifetime.
    }
    return access;
  }

  private async safeCondition(): Promise<BrowserStorageCondition> {
    try {
      return await this.storage.condition();
    } catch {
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

export interface EntryRecoveryNoticeProps {
  readonly reason: Exclude<BrowserStorageCondition, 'AVAILABLE'>;
  readonly onContinue: () => void;
}

export function EntryRecoveryNotice(props: EntryRecoveryNoticeProps): ReactElement {
  return (
    <>
      <CompanionChatAccessibilityStyles />
      <main className="companion-chat-shell" data-recovery-reason={props.reason}>
        <section className="companion-chat-section" aria-labelledby="entry-recovery-heading">
          <h1 id="entry-recovery-heading" tabIndex={-1} lang={RECOVERY_COPY.heading.locale}>
            {RECOVERY_COPY.heading.text}
          </h1>
          <p lang={RECOVERY_COPY.limitation.locale}>{RECOVERY_COPY.limitation.text}</p>
          <button className="companion-chat-control" type="button" onClick={props.onContinue}>
            {RECOVERY_COPY.action.text}
          </button>
        </section>
      </main>
    </>
  );
}
