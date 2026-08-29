import { enforceCuratedResponseProvenance } from './chat-orchestration.js';
function midpoint(lowerExclusive, upperInclusive) {
    return (lowerExclusive + upperInclusive) / 2;
}
/** Finds separating thresholds from curator labels and fails if labels overlap. */
export function calibrateRetrievalThresholds(contentVersion, labels) {
    const direct = labels.filter((label) => label.expectedMode === 'DIRECT');
    const closest = labels.filter((label) => label.expectedMode === 'CLOSEST');
    const unavailable = labels.filter((label) => label.expectedMode === 'UNAVAILABLE');
    if (contentVersion.trim().length === 0 || direct.length === 0 || closest.length === 0 || unavailable.length === 0) {
        throw new Error('Calibration requires a content version and labels for every retrieval outcome');
    }
    if (labels.some((label) => !Number.isFinite(label.score) || label.score < 0 || label.score > 1)) {
        throw new RangeError('Calibration scores must be between 0 and 1');
    }
    const minDirect = Math.min(...direct.map((label) => label.score));
    const maxNonDirect = Math.max(...[...closest, ...unavailable].map((label) => label.score));
    const minAvailable = Math.min(...[...direct, ...closest].map((label) => label.score));
    const maxUnavailable = Math.max(...unavailable.map((label) => label.score));
    if (maxNonDirect >= minDirect || maxUnavailable >= minAvailable) {
        throw new Error('Curator labels overlap; no deterministic direct/closest thresholds exist');
    }
    const thresholds = {
        contentVersion,
        direct: midpoint(maxNonDirect, minDirect),
        closest: midpoint(maxUnavailable, minAvailable),
        labelCount: labels.length,
    };
    if (thresholds.closest > thresholds.direct) {
        throw new Error('Calibrated closest threshold exceeded direct threshold');
    }
    return Object.freeze(thresholds);
}
function sameIds(actual, expected) {
    return actual.length === expected.length && actual.every((id, index) => id === expected[index]);
}
/** Evaluates structured outcomes and treats every provenance mismatch as unsupported output. */
export async function runCuratorRetrievalEvaluation(cases, respond) {
    const results = [];
    for (const evaluationCase of cases) {
        const issues = [];
        let unsupportedFactualOutput = false;
        let response;
        try {
            response = enforceCuratedResponseProvenance({
                response: await respond(evaluationCase),
                bundle: evaluationCase.bundle,
                wrappers: evaluationCase.wrappers,
                expectedExpiresAt: evaluationCase.expectedExpiresAt,
                expectedWrapperId: evaluationCase.expectedWrapperId,
            });
        }
        catch {
            unsupportedFactualOutput = true;
            issues.push('PROVENANCE_REJECTED');
        }
        if (response !== undefined) {
            if (response.mode !== evaluationCase.expectedMode)
                issues.push('MODE_MISMATCH');
            if (response.wrapperId !== evaluationCase.expectedWrapperId)
                issues.push('WRAPPER_MISMATCH');
            if (!sameIds(response.fragments.map((fragment) => fragment.factId), evaluationCase.expectedFactIds)) {
                issues.push('FACT_MISMATCH');
            }
        }
        results.push(Object.freeze({
            caseId: evaluationCase.caseId,
            passed: issues.length === 0,
            unsupportedFactualOutput,
            issues: Object.freeze(issues),
        }));
    }
    const frozenResults = Object.freeze(results);
    return Object.freeze({
        total: results.length,
        passed: results.filter((result) => result.passed).length,
        unsupportedFactualOutputCount: results.filter((result) => result.unsupportedFactualOutput).length,
        results: frozenResults,
    });
}
export function assertCuratorRetrievalEvaluationPasses(report) {
    if (report.unsupportedFactualOutputCount !== 0 || report.passed !== report.total) {
        throw new Error(`Retrieval evaluation failed: ${report.passed}/${report.total} passed; ` +
            `${report.unsupportedFactualOutputCount} unsupported factual outputs`);
    }
}
//# sourceMappingURL=retrieval-evaluation.js.map