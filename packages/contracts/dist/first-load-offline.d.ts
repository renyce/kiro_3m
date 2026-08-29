import type { ReactElement } from 'react';
export type ExhibitRouteLoadState = {
    readonly state: 'LOAD_EXHIBIT';
} | {
    readonly state: 'LOAD_CACHED_EXHIBIT';
} | {
    readonly state: 'UNCACHED_OFFLINE';
};
/** Prevents a partial exhibit from rendering when approved content is absent. */
export declare function resolveExhibitRouteLoadState(input: {
    readonly online: boolean;
    readonly hasCachedApprovedContent: boolean;
}): ExhibitRouteLoadState;
export interface FirstLoadOfflineStateProps {
    readonly onRetry?: () => void;
}
/** May be hosted by the cached shell or the platform navigation fallback. */
export declare function FirstLoadOfflineState(props: FirstLoadOfflineStateProps): ReactElement;
//# sourceMappingURL=first-load-offline.d.ts.map