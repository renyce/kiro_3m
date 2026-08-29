export type TraitKey =
  | 'social_orientation'
  | 'activity_window'
  | 'risk_style'
  | 'decision_pace'
  | 'resource_strategy'
  | 'novelty_style';

export const TRAIT_KEYS = Object.freeze([
  'social_orientation',
  'activity_window',
  'risk_style',
  'decision_pace',
  'resource_strategy',
  'novelty_style',
] as const satisfies readonly TraitKey[]);

export interface TraitDimension {
  readonly key: TraitKey;
  readonly globalWeight: number;
  readonly explicitCoverageTarget: number;
}

export interface QuestionOptionMapping {
  readonly questionId: string;
  readonly optionId: string;
  readonly traitModelVersion: string;
  readonly contributions: Readonly<Partial<Record<TraitKey, {
    readonly value: number;
    readonly evidenceWeight: number;
  }>>>;
  readonly status: 'APPROVED' | 'RETIRED';
}

export interface AnimalTraitVector {
  readonly animalId: string;
  readonly exhibitId: string;
  readonly traitModelVersion: string;
  readonly traits: Readonly<Record<TraitKey, {
    readonly value: number;
    readonly evidenceConfidence: number;
    readonly evidenceFactIds: readonly string[];
    readonly definitiveRevealLineIds: readonly string[];
    readonly preliminaryRevealLineIds: readonly string[];
  }>>;
  readonly status: 'APPROVED' | 'RETIRED';
}

export interface TraitModelBundle {
  readonly traitModelVersion: string;
  readonly formulaVersion: string;
  readonly status: 'APPROVED' | 'DISABLED';
  readonly dimensions: readonly TraitDimension[];
  readonly mappings: readonly QuestionOptionMapping[];
  readonly animalVectors: readonly AnimalTraitVector[];
  readonly thresholds: {
    readonly definitiveVisits: number;
    readonly definitiveAnswers: number;
    readonly definitiveCoveredDimensions: number;
    readonly definitiveCoverage: number;
    readonly definitiveConfidence: number;
    readonly preliminaryVisits: number;
    readonly preliminaryAnswers: number;
    readonly preliminaryCoveredDimensions: number;
    readonly tieEpsilon: number;
  };
}

export interface TraitAnswer {
  readonly exhibitId: string;
  readonly questionId: string;
  readonly optionId: string;
}

export interface VisitedAnimal {
  readonly exhibitId: string;
  readonly animalId: string;
}

export type RevealState = 'DEFINITIVE' | 'PRELIMINARY' | 'IN_PROGRESS' | 'UNAVAILABLE';

export interface RevealProjection {
  readonly sessionId: string;
  readonly resultState: RevealState;
  readonly animalId?: string;
  readonly revealLineIds: readonly string[];
  readonly traitModelVersion: string;
  readonly formulaVersion: string;
  readonly contentVersion: string;
  readonly expiresAt: string;
}

export interface MatchProgress {
  readonly visitedAnimals: number;
  readonly currentAnswers: number;
  readonly coveredDimensions: number;
  readonly totalDimensions: number;
  readonly visitsNeededForPreliminary: number;
  readonly answersNeededForPreliminary: number;
  readonly visitsNeededForDefinitive: number;
  readonly answersNeededForDefinitive: number;
}

export interface SpiritAnimalEvaluation {
  readonly projection: RevealProjection;
  readonly progress: MatchProgress;
}

export interface EvaluateSpiritAnimalInput {
  readonly sessionId: string;
  readonly contentVersion: string;
  readonly expiresAt: string;
  readonly consentGranted: boolean;
  readonly visitedAnimals: readonly VisitedAnimal[];
  readonly answers: readonly TraitAnswer[];
  readonly model: TraitModelBundle;
}

interface ProfileDimension {
  readonly value: number;
  readonly explicitWeight: number;
  readonly coverage: number;
}

interface RankedCandidate {
  readonly vector: AnimalTraitVector;
  readonly similarity: number;
  readonly strongOverlaps: number;
  readonly overlapLineIds: readonly string[];
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function rounded(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function deterministicTieValue(sessionId: string, animalId: string, version: string): number {
  const input = `${sessionId}|${animalId}|${version}`;
  let hash = 2_166_136_261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

function validModel(model: TraitModelBundle): boolean {
  if (model.status !== 'APPROVED' || model.dimensions.length !== TRAIT_KEYS.length) return false;
  const keys = new Set(model.dimensions.map((dimension) => dimension.key));
  if (TRAIT_KEYS.some((key) => !keys.has(key))) return false;
  return model.dimensions.every((dimension) =>
    Number.isFinite(dimension.globalWeight) && dimension.globalWeight > 0 &&
    Number.isFinite(dimension.explicitCoverageTarget) && dimension.explicitCoverageTarget > 0);
}

function buildProfile(
  answers: readonly TraitAnswer[],
  model: TraitModelBundle,
): Readonly<Partial<Record<TraitKey, ProfileDimension>>> {
  const currentAnswers = new Map(answers.map((answer) => [answer.exhibitId, answer]));
  const totals = new Map<TraitKey, { weighted: number; weight: number }>();
  for (const answer of currentAnswers.values()) {
    const mapping = model.mappings.find((candidate) =>
      candidate.status === 'APPROVED' &&
      candidate.traitModelVersion === model.traitModelVersion &&
      candidate.questionId === answer.questionId &&
      candidate.optionId === answer.optionId);
    if (mapping === undefined) continue;
    for (const [rawKey, contribution] of Object.entries(mapping.contributions)) {
      const key = rawKey as TraitKey;
      if (contribution === undefined || !TRAIT_KEYS.includes(key)) continue;
      if (!Number.isFinite(contribution.value) || contribution.value < -1 || contribution.value > 1 ||
          !Number.isFinite(contribution.evidenceWeight) || contribution.evidenceWeight <= 0) continue;
      const total = totals.get(key) ?? { weighted: 0, weight: 0 };
      total.weighted += contribution.value * contribution.evidenceWeight;
      total.weight += contribution.evidenceWeight;
      totals.set(key, total);
    }
  }

  const profile: Partial<Record<TraitKey, ProfileDimension>> = {};
  for (const dimension of model.dimensions) {
    const total = totals.get(dimension.key);
    if (total === undefined || total.weight === 0) continue;
    profile[dimension.key] = {
      value: rounded(total.weighted / total.weight),
      explicitWeight: rounded(total.weight),
      coverage: rounded(Math.min(1, total.weight / dimension.explicitCoverageTarget)),
    };
  }
  return profile;
}

function rankCandidate(
  vector: AnimalTraitVector,
  profile: Readonly<Partial<Record<TraitKey, ProfileDimension>>>,
  model: TraitModelBundle,
): RankedCandidate | undefined {
  let weightedDistance = 0;
  let quality = 0;
  let strongOverlaps = 0;
  const overlaps: Array<{ strength: number; lineId: string }> = [];

  for (const dimension of model.dimensions) {
    const profileDimension = profile[dimension.key];
    const animalDimension = vector.traits[dimension.key];
    if (profileDimension === undefined || animalDimension === undefined ||
        animalDimension.evidenceFactIds.length === 0 ||
        !Number.isFinite(animalDimension.value) || animalDimension.value < -1 || animalDimension.value > 1 ||
        !Number.isFinite(animalDimension.evidenceConfidence) || animalDimension.evidenceConfidence <= 0) continue;
    const dimensionQuality = dimension.globalWeight * profileDimension.coverage *
      animalDimension.evidenceConfidence;
    const normalizedDistance = Math.abs(profileDimension.value - animalDimension.value) / 2;
    weightedDistance += dimensionQuality * normalizedDistance;
    quality += dimensionQuality;
    if (normalizedDistance <= 0.125 && profileDimension.coverage >= 0.5 &&
        animalDimension.evidenceConfidence >= 0.8) strongOverlaps += 1;
    const lineId = animalDimension.definitiveRevealLineIds[0];
    if (lineId !== undefined) {
      overlaps.push({ strength: dimensionQuality * (1 - normalizedDistance), lineId });
    }
  }
  if (quality === 0) return undefined;
  const overlapLineIds = [...new Set(
    overlaps.sort((left, right) => right.strength - left.strength).map((overlap) => overlap.lineId),
  )].slice(0, 3);
  return {
    vector,
    similarity: rounded(1 - weightedDistance / quality),
    strongOverlaps,
    overlapLineIds,
  };
}

function progressFor(
  visitedCount: number,
  answerCount: number,
  coveredDimensions: number,
  model: TraitModelBundle,
): MatchProgress {
  return Object.freeze({
    visitedAnimals: visitedCount,
    currentAnswers: answerCount,
    coveredDimensions,
    totalDimensions: TRAIT_KEYS.length,
    visitsNeededForPreliminary: Math.max(0, model.thresholds.preliminaryVisits - visitedCount),
    answersNeededForPreliminary: Math.max(0, model.thresholds.preliminaryAnswers - answerCount),
    visitsNeededForDefinitive: Math.max(0, model.thresholds.definitiveVisits - visitedCount),
    answersNeededForDefinitive: Math.max(0, model.thresholds.definitiveAnswers - answerCount),
  });
}

function projection(
  input: EvaluateSpiritAnimalInput,
  resultState: RevealState,
  animalId?: string,
  revealLineIds: readonly string[] = [],
): RevealProjection {
  return Object.freeze({
    sessionId: input.sessionId,
    resultState,
    ...(animalId === undefined ? {} : { animalId }),
    revealLineIds: Object.freeze([...revealLineIds]),
    traitModelVersion: input.model.traitModelVersion,
    formulaVersion: input.model.formulaVersion,
    contentVersion: input.contentVersion,
    expiresAt: input.expiresAt,
  });
}

export function evaluateSpiritAnimal(input: EvaluateSpiritAnimalInput): SpiritAnimalEvaluation {
  const model = input.model;
  const visited = new Map(input.visitedAnimals.map((animal) => [animal.exhibitId, animal]));
  const answers = new Map(input.answers.map((answer) => [answer.exhibitId, answer]));
  const profile = validModel(model) ? buildProfile([...answers.values()], model) : {};
  const coveredDimensions = Object.values(profile).filter((dimension) =>
    dimension !== undefined && dimension.coverage >= 0.5).length;
  const matchProgress = progressFor(visited.size, answers.size, coveredDimensions, model);

  if (!input.consentGranted || !validModel(model)) {
    return { projection: projection(input, 'UNAVAILABLE'), progress: matchProgress };
  }

  const candidates = model.animalVectors
    .filter((vector) => vector.status === 'APPROVED' &&
      vector.traitModelVersion === model.traitModelVersion &&
      visited.get(vector.exhibitId)?.animalId === vector.animalId &&
      TRAIT_KEYS.every((key) => vector.traits[key]?.evidenceFactIds.length > 0))
    .map((vector) => rankCandidate(vector, profile, model))
    .filter((candidate): candidate is RankedCandidate => candidate !== undefined)
    .sort((left, right) => right.similarity - left.similarity);

  const first = candidates[0];
  if (first === undefined) {
    return { projection: projection(input, 'IN_PROGRESS'), progress: matchProgress };
  }
  const tieSet = candidates.filter((candidate) =>
    first.similarity - candidate.similarity <= model.thresholds.tieEpsilon);
  tieSet.sort((left, right) =>
    right.strongOverlaps - left.strongOverlaps ||
    deterministicTieValue(input.sessionId, right.vector.animalId, model.traitModelVersion) -
      deterministicTieValue(input.sessionId, left.vector.animalId, model.traitModelVersion));
  const winner = tieSet[0] ?? first;
  const runnerUp = candidates.find((candidate) => candidate.vector.animalId !== winner.vector.animalId);
  const coverage = model.dimensions.reduce((sum, dimension) =>
    sum + dimension.globalWeight * (profile[dimension.key]?.coverage ?? 0), 0) /
    model.dimensions.reduce((sum, dimension) => sum + dimension.globalWeight, 0);
  const separation = runnerUp === undefined
    ? 0
    : clamp((winner.similarity - runnerUp.similarity) / 0.15, 0, 1);
  const confidence = clamp(
    0.25 * Math.min(visited.size / model.thresholds.definitiveVisits, 1) +
    0.25 * Math.min(answers.size / model.thresholds.definitiveVisits, 1) +
    0.20 * coverage +
    0.20 * winner.similarity +
    0.10 * separation,
    0,
    1,
  );
  const definitive = visited.size >= model.thresholds.definitiveVisits &&
    answers.size >= model.thresholds.definitiveAnswers &&
    coveredDimensions >= model.thresholds.definitiveCoveredDimensions &&
    coverage >= model.thresholds.definitiveCoverage &&
    confidence >= model.thresholds.definitiveConfidence;
  const preliminary = visited.size >= model.thresholds.preliminaryVisits &&
    answers.size >= model.thresholds.preliminaryAnswers &&
    coveredDimensions >= model.thresholds.preliminaryCoveredDimensions;

  if (definitive) {
    return {
      projection: projection(input, 'DEFINITIVE', winner.vector.animalId, winner.overlapLineIds),
      progress: matchProgress,
    };
  }
  if (preliminary) {
    const preliminaryLines = winner.overlapLineIds.map((lineId) =>
      lineId.replace('.definitive.', '.preliminary.'));
    return {
      projection: projection(input, 'PRELIMINARY', winner.vector.animalId, preliminaryLines),
      progress: matchProgress,
    };
  }
  return { projection: projection(input, 'IN_PROGRESS'), progress: matchProgress };
}

export * from './synthetic-model.js';
