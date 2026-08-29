import type { ReactElement } from 'react';
import type { ChatWrapperBundle, CuratedChatResponse, ExhibitContentBundle } from './companion-chat.js';
export type CompanionChatUiState = {
    readonly state: 'IDLE';
} | {
    readonly state: 'ANSWER';
    readonly response: CuratedChatResponse;
    readonly expectedWrapperId: string;
} | {
    readonly state: 'CONTENT_UNAVAILABLE';
} | {
    readonly state: 'RATE_LIMITED';
} | {
    readonly state: 'RETRYABLE_FAILURE';
} | {
    readonly state: 'SYNCING';
} | {
    readonly state: 'SYNCED';
    readonly synchronizedEventCount: number;
} | {
    readonly state: 'SYNC_FAILED';
} | {
    readonly state: 'SESSION_EXPIRED';
};
export declare function resolveCompanionChatUiError(error: unknown): CompanionChatUiState;
export declare function blocksChatInput(state: CompanionChatUiState): boolean;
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
export declare function CompanionChatStatusRegion(props: CompanionChatStatusRegionProps): ReactElement;
//# sourceMappingURL=companion-chat-ui-state.d.ts.map