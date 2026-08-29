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

const POLLY_DEPENDENCY = /(?:^|[/_-])(?:amazon-)?polly(?:$|[/_-])|client-polly/i;
const FORBIDDEN_REQUIREMENT = /audio|camera|microphone|pwa[\s_-]*install|social[\s_-]*login|instagram/i;
const FORBIDDEN_PERMISSION = /camera|microphone/i;
const VOICE_CONTROL = /voice|speech|listen|audio/i;

/** Static runtime/configuration guard for capabilities excluded from the MVP journey. */
export function auditCompanionRuntimeCapabilities(
  snapshot: CompanionRuntimeCapabilitySnapshot,
): CapabilityGuardResult {
  const violations: string[] = [];
  for (const dependency of Object.keys(snapshot.runtimeDependencies)) {
    if (POLLY_DEPENDENCY.test(dependency)) {
      violations.push(`FORBIDDEN_POLLY_DEPENDENCY:${dependency}`);
    }
  }
  for (const capability of snapshot.requiredCapabilities) {
    if (FORBIDDEN_REQUIREMENT.test(capability)) {
      violations.push(`FORBIDDEN_REQUIRED_CAPABILITY:${capability}`);
    }
  }
  for (const permission of snapshot.requestedPermissions) {
    if (FORBIDDEN_PERMISSION.test(permission)) {
      violations.push(`FORBIDDEN_PERMISSION:${permission}`);
    }
  }
  for (const control of snapshot.exposedControlIds) {
    if (VOICE_CONTROL.test(control)) {
      violations.push(`FORBIDDEN_VOICE_CONTROL:${control}`);
    }
  }
  return Object.freeze({
    compliant: violations.length === 0,
    violations: Object.freeze(violations),
  });
}

export function assertCompanionRuntimeCapabilities(
  snapshot: CompanionRuntimeCapabilitySnapshot,
): void {
  const result = auditCompanionRuntimeCapabilities(snapshot);
  if (!result.compliant) {
    throw new Error(`Companion Chat capability guard failed: ${result.violations.join(', ')}`);
  }
}

/** Every unsuccessful optional Instagram path must preserve immediate guest continuation. */
export function assertImmediateGuestContinuation(
  outcome: InstagramOAuthOutcome,
  expectedSessionId: string,
): asserts outcome is Extract<InstagramOAuthOutcome, { linked: false }> {
  if (
    outcome.linked ||
    outcome.sessionId !== expectedSessionId ||
    outcome.continueAsGuest !== true
  ) {
    throw new Error('Optional social access did not preserve the existing guest continuation');
  }
}
