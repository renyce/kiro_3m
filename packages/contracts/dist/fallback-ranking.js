export class CircuitBreaker {
    #failureThreshold;
    #resetAfterMs;
    #now;
    #failures = 0;
    #openedAt;
    #halfOpenRequestInFlight = false;
    #generation = 0;
    constructor(options) {
        if (!Number.isInteger(options.failureThreshold) || options.failureThreshold < 1) {
            throw new RangeError('Circuit failure threshold must be a positive integer');
        }
        if (!Number.isFinite(options.resetAfterMs) || options.resetAfterMs < 0) {
            throw new RangeError('Circuit reset duration must be nonnegative');
        }
        this.#failureThreshold = options.failureThreshold;
        this.#resetAfterMs = options.resetAfterMs;
        this.#now = options.now ?? Date.now;
    }
    state() {
        if (this.#openedAt === undefined)
            return 'CLOSED';
        return this.#now() - this.#openedAt >= this.#resetAfterMs
            ? 'HALF_OPEN'
            : 'OPEN';
    }
    admit() {
        const state = this.state();
        if (state === 'OPEN' || (state === 'HALF_OPEN' && this.#halfOpenRequestInFlight)) {
            return undefined;
        }
        const halfOpen = state === 'HALF_OPEN';
        if (halfOpen)
            this.#halfOpenRequestInFlight = true;
        return Object.freeze({ generation: this.#generation, halfOpen });
    }
    recordSuccess(admission) {
        if (admission.generation !== this.#generation)
            return;
        this.#failures = 0;
        this.#openedAt = undefined;
        this.#halfOpenRequestInFlight = false;
        if (admission.halfOpen)
            this.#generation += 1;
    }
    recordFailure(admission) {
        if (admission.generation !== this.#generation)
            return;
        this.#halfOpenRequestInFlight = false;
        this.#failures += 1;
        if (admission.halfOpen || this.#failures >= this.#failureThreshold) {
            this.#openedAt = this.#now();
            this.#generation += 1;
        }
    }
}
export class BedrockRankingFailure extends Error {
    kind;
    constructor(kind, message = kind) {
        super(message);
        this.kind = kind;
        this.name = 'BedrockRankingFailure';
    }
}
function assertThresholds(direct, closest) {
    if (!Number.isFinite(direct) ||
        !Number.isFinite(closest) ||
        direct < 0 ||
        direct > 1 ||
        closest < 0 ||
        closest > direct) {
        throw new RangeError('Ranking thresholds must satisfy 0 <= closest <= direct <= 1');
    }
}
function approvedCandidates(request) {
    return request.candidates
        .filter((candidate) => candidate.status === 'APPROVED' &&
        candidate.exhibitId === request.exhibitId &&
        candidate.contentVersion === request.contentVersion &&
        candidate.locale === request.locale &&
        Number.isFinite(candidate.score) &&
        candidate.score >= 0 &&
        candidate.score <= 1)
        .sort((left, right) => right.score - left.score || left.factId.localeCompare(right.factId));
}
function select(candidate, request, source) {
    if (candidate === undefined || candidate.score < request.closestThreshold) {
        return Object.freeze({ mode: 'UNAVAILABLE', source: 'VERIFIED_UNAVAILABLE' });
    }
    return Object.freeze({
        mode: candidate.score >= request.directThreshold ? 'DIRECT' : 'CLOSEST',
        candidateId: candidate.factId,
        score: candidate.score,
        source,
    });
}
/** Local ranking is deterministic and silently excludes unapproved/wrong-scope data. */
export function rankDeterministically(request) {
    assertThresholds(request.directThreshold, request.closestThreshold);
    return select(approvedCandidates(request)[0], request, 'DETERMINISTIC');
}
/** Uses Bedrock ordering when healthy; every failure/open state uses curated fallback. */
export async function rankWithCircuitBreaker(request, circuit, invokeBedrock) {
    assertThresholds(request.directThreshold, request.closestThreshold);
    const approved = approvedCandidates(request);
    const admission = circuit.admit();
    if (admission === undefined) {
        return select(approved[0], request, 'DETERMINISTIC');
    }
    try {
        const reranked = await invokeBedrock();
        const allowed = new Map(approved.map((candidate) => [candidate.factId, candidate]));
        if (new Set(reranked.candidateIds).size !== reranked.candidateIds.length ||
            reranked.candidateIds.some((id) => !allowed.has(id))) {
            throw new BedrockRankingFailure('INVALID_OUTPUT', 'Bedrock returned duplicate or out-of-scope candidate IDs');
        }
        circuit.recordSuccess(admission);
        const selected = reranked.candidateIds.length === 0
            ? approved[0]
            : allowed.get(reranked.candidateIds[0]);
        return select(selected, request, reranked.candidateIds.length === 0 ? 'DETERMINISTIC' : 'BEDROCK');
    }
    catch {
        circuit.recordFailure(admission);
        return select(approved[0], request, 'DETERMINISTIC');
    }
}
//# sourceMappingURL=fallback-ranking.js.map