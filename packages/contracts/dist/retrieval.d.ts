import { type ExhibitContentBundle } from './companion-chat.js';
import type { ResolvedExhibitScope } from './routing.js';
export interface RetrievalThresholds {
    readonly direct: number;
    readonly closest: number;
}
export interface RetrievalCandidate {
    readonly factId: string;
    readonly score: number;
    readonly lexicalScore: number;
    readonly embeddingScore?: number;
}
export interface RetrievalResult {
    readonly classification: 'DIRECT' | 'CLOSEST' | 'UNAVAILABLE';
    readonly candidates: readonly RetrievalCandidate[];
    readonly selectedFactId?: string;
}
export interface CandidateRetrievalInput {
    readonly question: string;
    readonly scope: ResolvedExhibitScope;
    readonly bundle: ExhibitContentBundle;
    readonly thresholds: RetrievalThresholds;
    readonly queryEmbedding?: readonly number[];
    readonly limit?: number;
}
export declare class RetrievalScopeError extends Error {
    constructor();
}
/** Scores only approved facts after exact exhibit/version/locale scope validation. */
export declare function retrieveApprovedCandidates(input: CandidateRetrievalInput): RetrievalResult;
//# sourceMappingURL=retrieval.d.ts.map