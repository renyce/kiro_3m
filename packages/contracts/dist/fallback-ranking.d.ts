import type { ChatResponseMode } from './companion-chat.js';
export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
export interface CircuitBreakerOptions {
    readonly failureThreshold: number;
    readonly resetAfterMs: number;
    readonly now?: () => number;
}
export interface CircuitAdmission {
    readonly generation: number;
    readonly halfOpen: boolean;
}
export declare class CircuitBreaker {
    #private;
    constructor(options: CircuitBreakerOptions);
    state(): CircuitState;
    admit(): CircuitAdmission | undefined;
    recordSuccess(admission: CircuitAdmission): void;
    recordFailure(admission: CircuitAdmission): void;
}
export interface CuratedRankingCandidate {
    readonly factId: string;
    readonly exhibitId: string;
    readonly contentVersion: string;
    readonly locale: 'en';
    readonly status: 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'RETIRED';
    readonly score: number;
}
export interface CuratedRankingRequest {
    readonly exhibitId: string;
    readonly contentVersion: string;
    readonly locale: 'en';
    readonly candidates: readonly CuratedRankingCandidate[];
    readonly directThreshold: number;
    readonly closestThreshold: number;
}
export type CuratedRankingResult = {
    readonly mode: Extract<ChatResponseMode, 'DIRECT' | 'CLOSEST'>;
    readonly candidateId: string;
    readonly score: number;
    readonly source: 'BEDROCK' | 'DETERMINISTIC';
} | {
    readonly mode: 'UNAVAILABLE';
    readonly source: 'VERIFIED_UNAVAILABLE';
};
export interface BedrockRankingAttempt {
    readonly candidateIds: readonly string[];
}
export type BedrockFailureKind = 'THROTTLED' | 'TIMEOUT' | 'UNAVAILABLE' | 'INVALID_OUTPUT';
export declare class BedrockRankingFailure extends Error {
    readonly kind: BedrockFailureKind;
    constructor(kind: BedrockFailureKind, message?: string);
}
/** Local ranking is deterministic and silently excludes unapproved/wrong-scope data. */
export declare function rankDeterministically(request: CuratedRankingRequest): CuratedRankingResult;
/** Uses Bedrock ordering when healthy; every failure/open state uses curated fallback. */
export declare function rankWithCircuitBreaker(request: CuratedRankingRequest, circuit: CircuitBreaker, invokeBedrock: () => Promise<BedrockRankingAttempt>): Promise<CuratedRankingResult>;
//# sourceMappingURL=fallback-ranking.d.ts.map