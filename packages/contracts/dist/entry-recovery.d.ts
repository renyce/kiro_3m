import type { ReactElement } from 'react';
import type { AnonymousSessionAccess, AnonymousSessionService } from './session.js';
export type BrowserStorageCondition = 'AVAILABLE' | 'CLEARED' | 'UNAVAILABLE' | 'PRIVATE_ISOLATED';
export interface RecoverableBrowserSessionStore {
    condition(): Promise<BrowserStorageCondition>;
    readLocator(): Promise<string | undefined>;
    writeLocator(locator: string): Promise<void>;
}
export type SessionEntryResult = {
    readonly state: 'READY';
    readonly access: AnonymousSessionAccess;
} | {
    readonly state: 'NEW_GUEST_REQUIRED';
    readonly reason: Exclude<BrowserStorageCondition, 'AVAILABLE'>;
};
/** Reads only browser storage; it never attempts device or cross-browser identification. */
export declare class SessionEntryRecoveryService {
    #private;
    private readonly sessions;
    private readonly storage;
    constructor(sessions: AnonymousSessionService, storage: RecoverableBrowserSessionStore);
    enter(): Promise<SessionEntryResult>;
    /** Starts anonymously without requiring or attempting social login. */
    continueWithNewGuest(): Promise<AnonymousSessionAccess>;
    private safeCondition;
}
export interface EntryRecoveryNoticeProps {
    readonly reason: Exclude<BrowserStorageCondition, 'AVAILABLE'>;
    readonly onContinue: () => void;
}
export declare function EntryRecoveryNotice(props: EntryRecoveryNoticeProps): ReactElement;
//# sourceMappingURL=entry-recovery.d.ts.map