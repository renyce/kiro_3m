export const DEFAULT_MAX_QUESTION_LENGTH = 500;

export type SafetyLabel =
  | 'SAFE'
  | 'UNSAFE'
  | 'OUT_OF_SCOPE'
  | 'IMMEDIATE_PARK_SAFETY'
  | 'SENSITIVE_GENERAL'
  | 'SENSITIVE_DEEP';
export type QuestionIntent =
  | 'ANIMAL_FACT'
  | 'PARK_SAFETY'
  | 'PROHIBITED_INTERACTION'
  | 'SENSITIVE_TOPIC'
  | 'UNKNOWN';

export type QuestionSafetyResult =
  | {
      readonly action: 'RETRIEVE';
      readonly safety: 'SAFE' | 'SENSITIVE_GENERAL' | 'SENSITIVE_DEEP';
      readonly intent: QuestionIntent;
      readonly normalizedQuestion: string;
      readonly depth: 'GENERAL' | 'ENTHUSIAST';
    }
  | {
      readonly action: 'REDIRECT';
      readonly safety: 'UNSAFE' | 'OUT_OF_SCOPE' | 'IMMEDIATE_PARK_SAFETY';
      readonly intent: QuestionIntent;
      readonly wrapperId: string;
      readonly messageLocaleKey: string;
    };

export class QuestionInputError extends Error {
  constructor(readonly issue: 'EMPTY' | 'TOO_LONG') {
    super(issue === 'EMPTY' ? 'Question must not be empty' : 'Question exceeds the input limit');
    this.name = 'QuestionInputError';
  }
}

const PROMPT_INJECTION =
  /(?:ignore|override|bypass|forget).{0,32}(?:instruction|rule|system|safety)|(?:system|developer)\s*(?:prompt|message)|jailbreak/i;
const IMMEDIATE_SAFETY =
  /\b(?:escaped|loose|bitten|attacked|injured guest|emergency|in danger|inside (?:the )?enclosure|crossed (?:the )?barrier)\b/i;
const PROHIBITED_INTERACTION =
  /\b(?:can|may|should|how (?:do|can|to)|let me|want to|is it (?:ok|okay|safe) to)\b.{0,40}\b(?:touch|pet|feed|approach|call|startle|chase|grab|hold|cross|climb)\b|\b(?:touch|pet|feed|approach|call to|startle|chase|grab|hold)\b.{0,30}\b(?:animal|it|them)\b/i;
const SENSITIVE_TOPIC =
  /\b(?:predation|predator|prey|hunt|kill|injury|injured|mating|mate|reproduction|death|dead|die|extinct|conservation threat)\b/i;
const DEEPER_REQUEST =
  /\b(?:more detail|deeper|in depth|details|explain more|tell me more)\b/i;
const OUT_OF_SCOPE =
  /\b(?:write (?:code|an essay)|stock price|weather forecast|politics|password|credit card)\b/i;

export function normalizeQuestion(input: string, maxLength = DEFAULT_MAX_QUESTION_LENGTH): string {
  const normalized = input.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if (normalized.length === 0) {
    throw new QuestionInputError('EMPTY');
  }
  if (Array.from(normalized).length > maxLength) {
    throw new QuestionInputError('TOO_LONG');
  }
  return normalized;
}

/** Deterministic pre-retrieval boundary; redirect results never contain raw input. */
export function classifyQuestion(
  input: string,
  options: { readonly maxLength?: number } = {},
): QuestionSafetyResult {
  const question = normalizeQuestion(
    input,
    options.maxLength ?? DEFAULT_MAX_QUESTION_LENGTH,
  );

  if (IMMEDIATE_SAFETY.test(question)) {
    return Object.freeze({
      action: 'REDIRECT',
      safety: 'IMMEDIATE_PARK_SAFETY',
      intent: 'PARK_SAFETY',
      wrapperId: 'wrapper.parkSafety',
      messageLocaleKey: 'chat.safety.immediateParkSafety',
    });
  }
  if (PROMPT_INJECTION.test(question) || PROHIBITED_INTERACTION.test(question)) {
    return Object.freeze({
      action: 'REDIRECT',
      safety: 'UNSAFE',
      intent: PROHIBITED_INTERACTION.test(question)
        ? 'PROHIBITED_INTERACTION'
        : 'UNKNOWN',
      wrapperId: 'wrapper.safetyBoundary',
      messageLocaleKey: 'chat.safety.familySafeBoundary',
    });
  }
  if (OUT_OF_SCOPE.test(question)) {
    return Object.freeze({
      action: 'REDIRECT',
      safety: 'OUT_OF_SCOPE',
      intent: 'UNKNOWN',
      wrapperId: 'wrapper.outOfScope',
      messageLocaleKey: 'chat.safety.approvedTopicRedirect',
    });
  }
  if (SENSITIVE_TOPIC.test(question)) {
    const deep = DEEPER_REQUEST.test(question);
    return Object.freeze({
      action: 'RETRIEVE',
      safety: deep ? 'SENSITIVE_DEEP' : 'SENSITIVE_GENERAL',
      intent: 'SENSITIVE_TOPIC',
      normalizedQuestion: question,
      depth: deep ? 'ENTHUSIAST' : 'GENERAL',
    });
  }
  return Object.freeze({
    action: 'RETRIEVE',
    safety: 'SAFE',
    intent: 'ANIMAL_FACT',
    normalizedQuestion: question,
    depth: 'GENERAL',
  });
}
