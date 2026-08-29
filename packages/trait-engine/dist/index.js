export const TRAIT_KEYS = Object.freeze([
    'social_orientation',
    'activity_window',
    'risk_style',
    'decision_pace',
    'resource_strategy',
    'novelty_style',
]);
function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
}
function rounded(value) {
    return Math.round(value * 1_000_000) / 1_000_000;
}
function deterministicTieValue(sessionId, animalId, version) {
    const input = `${sessionId}|${animalId}|${version}`;
    let hash = 2_166_136_261;
    for (let index = 0; index < input.length; index += 1) {
        hash ^= input.charCodeAt(index);
        hash = Math.imul(hash, 16_777_619);
    }
    return hash >>> 0;
}
function validModel(model) {
    if (model.status !== 'APPROVED' || model.dimensions.length !== TRAIT_KEYS.length)
        return false;
    const keys = new Set(model.dimensions.map((dimension) => dimension.key));
    if (TRAIT_KEYS.some((key) => !keys.has(key)))
        return false;
    return model.dimensions.every((dimension) => Number.isFinite(dimension.globalWeight) && dimension.globalWeight > 0 &&
        Number.isFinite(dimension.explicitCoverageTarget) && dimension.explicitCoverageTarget > 0);
}
function buildProfile(answers, model) {
    const currentAnswers = new Map(answers.map((answer) => [answer.exhibitId, answer]));
    const totals = new Map();
    for (const answer of currentAnswers.values()) {
        const mapping = model.mappings.find((candidate) => candidate.status === 'APPROVED' &&
            candidate.traitModelVersion === model.traitModelVersion &&
            candidate.questionId === answer.questionId &&
            candidate.optionId === answer.optionId);
        if (mapping === undefined)
            continue;
        for (const [rawKey, contribution] of Object.entries(mapping.contributions)) {
            const key = rawKey;
            if (contribution === undefined || !TRAIT_KEYS.includes(key))
                continue;
            if (!Number.isFinite(contribution.value) || contribution.value < -1 || contribution.value > 1 ||
                !Number.isFinite(contribution.evidenceWeight) || contribution.evidenceWeight <= 0)
                continue;
            const total = totals.get(key) ?? { weighted: 0, weight: 0 };
            total.weighted += contribution.value * contribution.evidenceWeight;
            total.weight += contribution.evidenceWeight;
            totals.set(key, total);
        }
    }
    const profile = {};
    for (const dimension of model.dimensions) {
        const total = totals.get(dimension.key);
        if (total === undefined || total.weight === 0)
            continue;
        profile[dimension.key] = {
            value: rounded(total.weighted / total.weight),
            explicitWeight: rounded(total.weight),
            coverage: rounded(Math.min(1, total.weight / dimension.explicitCoverageTarget)),
        };
    }
    return profile;
}
function rankCandidate(vector, profile, model) {
    let weightedDistance = 0;
    let quality = 0;
    let strongOverlaps = 0;
    const overlaps = [];
    for (const dimension of model.dimensions) {
        const profileDimension = profile[dimension.key];
        const animalDimension = vector.traits[dimension.key];
        if (profileDimension === undefined || animalDimension === undefined ||
            animalDimension.evidenceFactIds.length === 0 ||
            !Number.isFinite(animalDimension.value) || animalDimension.value < -1 || animalDimension.value > 1 ||
            !Number.isFinite(animalDimension.evidenceConfidence) || animalDimension.evidenceConfidence <= 0)
            continue;
        const dimensionQuality = dimension.globalWeight * profileDimension.coverage *
            animalDimension.evidenceConfidence;
        const normalizedDistance = Math.abs(profileDimension.value - animalDimension.value) / 2;
        weightedDistance += dimensionQuality * normalizedDistance;
        quality += dimensionQuality;
        if (normalizedDistance <= 0.125 && profileDimension.coverage >= 0.5 &&
            animalDimension.evidenceConfidence >= 0.8)
            strongOverlaps += 1;
        const lineId = animalDimension.definitiveRevealLineIds[0];
        if (lineId !== undefined) {
            overlaps.push({ strength: dimensionQuality * (1 - normalizedDistance), lineId });
        }
    }
    if (quality === 0)
        return undefined;
    const overlapLineIds = [...new Set(overlaps.sort((left, right) => right.strength - left.strength).map((overlap) => overlap.lineId))].slice(0, 3);
    return {
        vector,
        similarity: rounded(1 - weightedDistance / quality),
        strongOverlaps,
        overlapLineIds,
    };
}
function progressFor(visitedCount, answerCount, coveredDimensions, model) {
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
function projection(input, resultState, animalId, revealLineIds = []) {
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
export function evaluateSpiritAnimal(input) {
    const model = input.model;
    const visited = new Map(input.visitedAnimals.map((animal) => [animal.exhibitId, animal]));
    const answers = new Map(input.answers.map((answer) => [answer.exhibitId, answer]));
    const profile = validModel(model) ? buildProfile([...answers.values()], model) : {};
    const coveredDimensions = Object.values(profile).filter((dimension) => dimension !== undefined && dimension.coverage >= 0.5).length;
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
        .filter((candidate) => candidate !== undefined)
        .sort((left, right) => right.similarity - left.similarity);
    const first = candidates[0];
    if (first === undefined) {
        return { projection: projection(input, 'IN_PROGRESS'), progress: matchProgress };
    }
    const tieSet = candidates.filter((candidate) => first.similarity - candidate.similarity <= model.thresholds.tieEpsilon);
    tieSet.sort((left, right) => right.strongOverlaps - left.strongOverlaps ||
        deterministicTieValue(input.sessionId, right.vector.animalId, model.traitModelVersion) -
            deterministicTieValue(input.sessionId, left.vector.animalId, model.traitModelVersion));
    const winner = tieSet[0] ?? first;
    const runnerUp = candidates.find((candidate) => candidate.vector.animalId !== winner.vector.animalId);
    const coverage = model.dimensions.reduce((sum, dimension) => sum + dimension.globalWeight * (profile[dimension.key]?.coverage ?? 0), 0) /
        model.dimensions.reduce((sum, dimension) => sum + dimension.globalWeight, 0);
    const separation = runnerUp === undefined
        ? 0
        : clamp((winner.similarity - runnerUp.similarity) / 0.15, 0, 1);
    const confidence = clamp(0.25 * Math.min(visited.size / model.thresholds.definitiveVisits, 1) +
        0.25 * Math.min(answers.size / model.thresholds.definitiveVisits, 1) +
        0.20 * coverage +
        0.20 * winner.similarity +
        0.10 * separation, 0, 1);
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
        const preliminaryLines = winner.overlapLineIds.map((lineId) => lineId.replace('.definitive.', '.preliminary.'));
        return {
            projection: projection(input, 'PRELIMINARY', winner.vector.animalId, preliminaryLines),
            progress: matchProgress,
        };
    }
    return { projection: projection(input, 'IN_PROGRESS'), progress: matchProgress };
}
export * from './synthetic-model.js';
//# sourceMappingURL=index.js.map