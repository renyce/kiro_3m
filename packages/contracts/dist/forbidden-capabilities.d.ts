import type { InstagramOAuthOutcome } from './oauth.js';
export interface CompanionRuntimeCapabilitySnapshot {
    readonly runtimeDependencies: Readonly<Record<string, string>>;
    readonly requiredCapabilities: readonly string[];
    readonly requestedPermissions: readonly string[];
    readonly exposedControlIds: readonly string[];
}
export interface CapabilityGuardResult {
    readonly compliant: boolean;
    readonly violations: readonly string[];
}
/** Static runtime/configuration guard for capabilities excluded from the MVP journey. */
export declare function auditCompanionRuntimeCapabilities(snapshot: CompanionRuntimeCapabilitySnapshot): CapabilityGuardResult;
export declare function assertCompanionRuntimeCapabilities(snapshot: CompanionRuntimeCapabilitySnapshot): void;
/** Every unsuccessful optional Instagram path must preserve immediate guest continuation. */
export declare function assertImmediateGuestContinuation(outcome: InstagramOAuthOutcome, expectedSessionId: string): asserts outcome is Extract<InstagramOAuthOutcome, {
    linked: false;
}>;
//# sourceMappingURL=forbidden-capabilities.d.ts.map