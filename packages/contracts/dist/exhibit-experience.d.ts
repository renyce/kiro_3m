import { type ReactElement } from 'react';
import { type ChatWrapperBundle, type CuratedChatResponse, type DepthMode, type ExhibitContentBundle } from './companion-chat.js';
import type { CompanionChatExpiryController } from './companion-chat-lifecycle.js';
import { type CompanionChatUiState } from './companion-chat-ui-state.js';
export interface SavedExhibitAnswer {
    readonly questionId: string;
    readonly optionId: string;
}
export interface ExhibitExperienceProps {
    readonly bundle: ExhibitContentBundle;
    readonly wrappers: ChatWrapperBundle;
    readonly savedAnswer?: SavedExhibitAnswer;
    /** @deprecated Prefer chatState so operational outcomes remain explicit. */
    readonly response?: CuratedChatResponse;
    /** Independently selected by the route loader from the trusted service result. */
    readonly expectedResponseWrapperId?: string;
    readonly chatState?: CompanionChatUiState;
    /** Trusted active-session expiry supplied by the route loader. */
    readonly sessionExpiresAt: string;
    readonly now: Date;
    /** Omission always starts in GENERAL; ENTHUSIAST is selected only through the control. */
    readonly depth?: DepthMode;
    readonly onDepthChange?: (depth: DepthMode) => void;
    readonly onAnswer: (input: {
        readonly questionId: string;
        readonly optionId: string;
        readonly traitMappingVersion: string;
    }) => void;
    readonly onAsk: (question: string, depth: DepthMode) => void;
    readonly onRetry?: () => void;
}
/** Renders only approved bundle records and provenance-gated chat responses. */
export declare function ExhibitExperience(props: ExhibitExperienceProps): ReactElement;
export interface ExpiringExhibitExperienceProps extends ExhibitExperienceProps {
    readonly expiryController: CompanionChatExpiryController;
}
/** Mounted route composition that transitions and starts cleanup at the cutoff. */
export declare function ExpiringExhibitExperience(props: ExpiringExhibitExperienceProps): ReactElement;
//# sourceMappingURL=exhibit-experience.d.ts.map