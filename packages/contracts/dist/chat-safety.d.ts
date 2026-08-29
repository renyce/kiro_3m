export declare const DEFAULT_MAX_QUESTION_LENGTH = 500;
export type SafetyLabel = 'SAFE' | 'UNSAFE' | 'OUT_OF_SCOPE' | 'IMMEDIATE_PARK_SAFETY' | 'SENSITIVE_GENERAL' | 'SENSITIVE_DEEP';
export type QuestionIntent = 'ANIMAL_FACT' | 'PARK_SAFETY' | 'PROHIBITED_INTERACTION' | 'SENSITIVE_TOPIC' | 'UNKNOWN';
export type QuestionSafetyResult = {
    readonly action: 'RETRIEVE';
    readonly safety: 'SAFE' | 'SENSITIVE_GENERAL' | 'SENSITIVE_DEEP';
    readonly intent: QuestionIntent;
    readonly normalizedQuestion: string;
    readonly depth: 'GENERAL' | 'ENTHUSIAST';
} | {
    readonly action: 'REDIRECT';
    readonly safety: 'UNSAFE' | 'OUT_OF_SCOPE' | 'IMMEDIATE_PARK_SAFETY';
    readonly intent: QuestionIntent;
    readonly wrapperId: string;
    readonly messageLocaleKey: string;
};
export declare class QuestionInputError extends Error {
    readonly issue: 'EMPTY' | 'TOO_LONG';
    constructor(issue: 'EMPTY' | 'TOO_LONG');
}
export declare function normalizeQuestion(input: string, maxLength?: number): string;
/** Deterministic pre-retrieval boundary; redirect results never contain raw input. */
export declare function classifyQuestion(input: string, options?: {
    readonly maxLength?: number;
}): QuestionSafetyResult;
//# sourceMappingURL=chat-safety.d.ts.map