import type { ChatResponseMode, ChatWrapperBundle, ExhibitContentBundle } from './companion-chat.js';
import type { RetrievalThresholds } from './retrieval.js';
export interface CuratorThresholdLabel {
    readonly caseId: string;
    readonly score: number;
    readonly expectedMode: 'DIRECT' | 'CLOSEST' | 'UNAVAILABLE';
}
export interface CalibratedRetrievalThresholds extends RetrievalThresholds {
    readonly contentVersion: string;
    readonly labelCount: number;
}
/** Finds separating thresholds from curator labels and fails if labels overlap. */
export declare function calibrateRetrievalThresholds(contentVersion: string, labels: readonly CuratorThresholdLabel[]): CalibratedRetrievalThresholds;
export interface CuratorRetrievalEvaluationCase {
    readonly caseId: string;
    readonly question: string;
    readonly expectedMode: ChatResponseMode;
    readonly expectedFactIds: readonly string[];
    readonly expectedWrapperId: string;
    readonly expectedExpiresAt: string;
    readonly bundle: ExhibitContentBundle;
    readonly wrappers: ChatWrapperBundle;
}
export interface RetrievalEvaluationCaseResult {
    readonly caseId: string;
    readonly passed: boolean;
    readonly unsupportedFactualOutput: boolean;
    readonly issues: readonly string[];
}
export interface RetrievalEvaluationReport {
    readonly total: number;
    readonly passed: number;
    readonly unsupportedFactualOutputCount: number;
    readonly results: readonly RetrievalEvaluationCaseResult[];
}
export type CuratedEvaluationResponder = (evaluationCase: CuratorRetrievalEvaluationCase) => Promise<unknown> | unknown;
/** Evaluates structured outcomes and treats every provenance mismatch as unsupported output. */
export declare function runCuratorRetrievalEvaluation(cases: readonly CuratorRetrievalEvaluationCase[], respond: CuratedEvaluationResponder): Promise<RetrievalEvaluationReport>;
export declare function assertCuratorRetrievalEvaluationPasses(report: RetrievalEvaluationReport): void;
//# sourceMappingURL=retrieval-evaluation.d.ts.map