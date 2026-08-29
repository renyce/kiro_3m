export type TraitKey = 'social_orientation' | 'activity_window' | 'risk_style' | 'decision_pace' | 'resource_strategy' | 'novelty_style';
export declare const TRAIT_KEYS: readonly ["social_orientation", "activity_window", "risk_style", "decision_pace", "resource_strategy", "novelty_style"];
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
export declare function evaluateSpiritAnimal(input: EvaluateSpiritAnimalInput): SpiritAnimalEvaluation;
export * from './synthetic-model.js';
//# sourceMappingURL=index.d.ts.map