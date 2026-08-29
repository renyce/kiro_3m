import {
  ExhibitContentBundleSchema,
  type ExhibitContentBundle,
  type FactRecord,
} from './companion-chat.js';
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

export class RetrievalScopeError extends Error {
  constructor() {
    super('Content bundle does not match the resolved exhibit scope');
    this.name = 'RetrievalScopeError';
  }
}

function validateThresholds(thresholds: RetrievalThresholds): void {
  if (
    !Number.isFinite(thresholds.direct) ||
    !Number.isFinite(thresholds.closest) ||
    thresholds.closest < 0 ||
    thresholds.direct > 1 ||
    thresholds.closest > thresholds.direct
  ) {
    throw new RangeError('Retrieval thresholds require 0 <= closest <= direct <= 1');
  }
}

function tokens(value: string): Set<string> {
  return new Set(
    value
      .normalize('NFKC')
      .toLocaleLowerCase('en')
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((token) => token.length > 1) ?? [],
  );
}

function lexicalScore(questionTokens: Set<string>, fact: FactRecord): number {
  const searchable = tokens(
    [
      ...fact.topics,
      ...fact.intents,
      fact.variants.general.text,
      fact.variants.enthusiast?.text ?? '',
    ].join(' '),
  );
  if (questionTokens.size === 0 || searchable.size === 0) {
    return 0;
  }
  let overlap = 0;
  for (const token of questionTokens) {
    if (searchable.has(token)) overlap += 1;
  }
  return overlap / questionTokens.size;
}

function cosineSimilarity(left: readonly number[], right: readonly number[]): number | undefined {
  if (left.length === 0 || left.length !== right.length) return undefined;
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index]!;
    const b = right[index]!;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined;
    dot += a * b;
    leftMagnitude += a * a;
    rightMagnitude += b * b;
  }
  if (leftMagnitude === 0 || rightMagnitude === 0) return undefined;
  return (dot / Math.sqrt(leftMagnitude * rightMagnitude) + 1) / 2;
}

function scoreFact(
  questionTokens: Set<string>,
  queryEmbedding: readonly number[] | undefined,
  fact: FactRecord,
): RetrievalCandidate {
  const lexical = lexicalScore(questionTokens, fact);
  const embedding =
    queryEmbedding === undefined || fact.embedding === undefined
      ? undefined
      : cosineSimilarity(queryEmbedding, fact.embedding);
  const score = embedding === undefined ? lexical : Math.max(lexical, embedding);
  return Object.freeze({
    factId: fact.factId,
    score,
    lexicalScore: lexical,
    ...(embedding === undefined ? {} : { embeddingScore: embedding }),
  });
}

/** Scores only approved facts after exact exhibit/version/locale scope validation. */
export function retrieveApprovedCandidates(
  input: CandidateRetrievalInput,
): RetrievalResult {
  validateThresholds(input.thresholds);
  const bundle = ExhibitContentBundleSchema.parse(input.bundle);
  if (
    bundle.exhibitId !== input.scope.exhibitId ||
    bundle.contentVersion !== input.scope.contentVersion ||
    bundle.locale !== input.scope.locale ||
    bundle.schemaVersion !== input.scope.schemaVersion ||
    bundle.status !== 'APPROVED'
  ) {
    throw new RetrievalScopeError();
  }

  const questionTokens = tokens(input.question);
  const candidates = bundle.facts
    .filter((fact) => fact.status === 'APPROVED')
    .map((fact) => scoreFact(questionTokens, input.queryEmbedding, fact))
    .sort((left, right) => right.score - left.score || left.factId.localeCompare(right.factId))
    .slice(0, input.limit ?? 5);
  const best = candidates[0];
  if (best === undefined || best.score < input.thresholds.closest) {
    return Object.freeze({ classification: 'UNAVAILABLE', candidates: Object.freeze(candidates) });
  }
  return Object.freeze({
    classification: best.score >= input.thresholds.direct ? 'DIRECT' : 'CLOSEST',
    candidates: Object.freeze(candidates),
    selectedFactId: best.factId,
  });
}
