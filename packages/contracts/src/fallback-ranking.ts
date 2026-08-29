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

export class CircuitBreaker {
  readonly #failureThreshold: number;
  readonly #resetAfterMs: number;
  readonly #now: () => number;
  #failures = 0;
  #openedAt: number | undefined;
  #halfOpenRequestInFlight = false;
  #generation = 0;

  constructor(options: CircuitBreakerOptions) {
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

  state(): CircuitState {
    if (this.#openedAt === undefined) return 'CLOSED';
    return this.#now() - this.#openedAt >= this.#resetAfterMs
      ? 'HALF_OPEN'
      : 'OPEN';
  }

  admit(): CircuitAdmission | undefined {
    const state = this.state();
    if (state === 'OPEN' || (state === 'HALF_OPEN' && this.#halfOpenRequestInFlight)) {
      return undefined;
    }
    const halfOpen = state === 'HALF_OPEN';
    if (halfOpen) this.#halfOpenRequestInFlight = true;
    return Object.freeze({ generation: this.#generation, halfOpen });
  }

  recordSuccess(admission: CircuitAdmission): void {
    if (admission.generation !== this.#generation) return;
    this.#failures = 0;
    this.#openedAt = undefined;
    this.#halfOpenRequestInFlight = false;
    if (admission.halfOpen) this.#generation += 1;
  }

  recordFailure(admission: CircuitAdmission): void {
    if (admission.generation !== this.#generation) return;
    this.#halfOpenRequestInFlight = false;
    this.#failures += 1;
    if (admission.halfOpen || this.#failures >= this.#failureThreshold) {
      this.#openedAt = this.#now();
      this.#generation += 1;
    }
  }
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

export type CuratedRankingResult =
  | {
      readonly mode: Extract<ChatResponseMode, 'DIRECT' | 'CLOSEST'>;
      readonly candidateId: string;
      readonly score: number;
      readonly source: 'BEDROCK' | 'DETERMINISTIC';
    }
  | {
      readonly mode: 'UNAVAILABLE';
      readonly source: 'VERIFIED_UNAVAILABLE';
    };

export interface BedrockRankingAttempt {
  readonly candidateIds: readonly string[];
}

export type BedrockFailureKind =
  | 'THROTTLED'
  | 'TIMEOUT'
  | 'UNAVAILABLE'
  | 'INVALID_OUTPUT';

export class BedrockRankingFailure extends Error {
  constructor(readonly kind: BedrockFailureKind, message: string = kind) {
    super(message);
    this.name = 'BedrockRankingFailure';
  }
}

function assertThresholds(direct: number, closest: number): void {
  if (
    !Number.isFinite(direct) ||
    !Number.isFinite(closest) ||
    direct < 0 ||
    direct > 1 ||
    closest < 0 ||
    closest > direct
  ) {
    throw new RangeError('Ranking thresholds must satisfy 0 <= closest <= direct <= 1');
  }
}

function approvedCandidates(
  request: CuratedRankingRequest,
): readonly CuratedRankingCandidate[] {
  return request.candidates
    .filter(
      (candidate) =>
        candidate.status === 'APPROVED' &&
        candidate.exhibitId === request.exhibitId &&
        candidate.contentVersion === request.contentVersion &&
        candidate.locale === request.locale &&
        Number.isFinite(candidate.score) &&
        candidate.score >= 0 &&
        candidate.score <= 1,
    )
    .sort(
      (left, right) =>
        right.score - left.score || left.factId.localeCompare(right.factId),
    );
}

function select(
  candidate: CuratedRankingCandidate | undefined,
  request: CuratedRankingRequest,
  source: 'BEDROCK' | 'DETERMINISTIC',
): CuratedRankingResult {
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
export function rankDeterministically(
  request: CuratedRankingRequest,
): CuratedRankingResult {
  assertThresholds(request.directThreshold, request.closestThreshold);
  return select(approvedCandidates(request)[0], request, 'DETERMINISTIC');
}

/** Uses Bedrock ordering when healthy; every failure/open state uses curated fallback. */
export async function rankWithCircuitBreaker(
  request: CuratedRankingRequest,
  circuit: CircuitBreaker,
  invokeBedrock: () => Promise<BedrockRankingAttempt>,
): Promise<CuratedRankingResult> {
  assertThresholds(request.directThreshold, request.closestThreshold);
  const approved = approvedCandidates(request);
  const admission = circuit.admit();
  if (admission === undefined) {
    return select(approved[0], request, 'DETERMINISTIC');
  }

  try {
    const reranked = await invokeBedrock();
    const allowed = new Map(approved.map((candidate) => [candidate.factId, candidate]));
    if (
      new Set(reranked.candidateIds).size !== reranked.candidateIds.length ||
      reranked.candidateIds.some((id) => !allowed.has(id))
    ) {
      throw new BedrockRankingFailure(
        'INVALID_OUTPUT',
        'Bedrock returned duplicate or out-of-scope candidate IDs',
      );
    }
    circuit.recordSuccess(admission);
    const selected = reranked.candidateIds.length === 0
      ? approved[0]
      : allowed.get(reranked.candidateIds[0]!);
    return select(selected, request, reranked.candidateIds.length === 0 ? 'DETERMINISTIC' : 'BEDROCK');
  } catch {
    circuit.recordFailure(admission);
    return select(approved[0], request, 'DETERMINISTIC');
  }
}
