import {
  ChatWrapperBundleSchema,
  ExhibitContentBundleSchema,
  type ChatWrapperBundle,
  type ExhibitContentBundle,
  type FactRecord,
  type LocalizedText,
} from './companion-chat.js';
import { isSchemaVersionCompatible } from './content-versioning.js';
import { createEnglishLocaleCatalog } from './localization.js';

export type PublicationValidationCode =
  | 'INVALID_BUNDLE'
  | 'SCOPE_MISMATCH'
  | 'NOT_APPROVED'
  | 'DUPLICATE_ID'
  | 'MISSING_REFERENCE'
  | 'INCOMPLETE_MAPPING'
  | 'LOCALE_INCOMPLETE'
  | 'FIRST_PERSON_MEANING_CHANGED'
  | 'UNSAFE_LANGUAGE'
  | 'UNREVIEWED_WRAPPER'
  | 'MISSING_WRAPPER_MODE'
  | 'UNEXPLAINED_TECHNICAL_TERM'
  | 'MUTABLE_OUTPUT';

export interface PublicationValidationIssue {
  readonly code: PublicationValidationCode;
  readonly path: string;
  readonly message: string;
}

export type PublicationValidationResult =
  | {
      readonly valid: true;
      readonly exhibits: readonly ExhibitContentBundle[];
      readonly wrappers: ChatWrapperBundle;
    }
  | { readonly valid: false; readonly issues: readonly PublicationValidationIssue[] };

export type ValidPublicationValidationResult = Extract<
  PublicationValidationResult,
  { readonly valid: true }
>;

const authenticatedValidationResults = new WeakSet<object>();

/** True only for a successful result created by validateCuratorPublication in this process. */
export function isAuthenticatedPublicationValidation(
  value: unknown,
): value is ValidPublicationValidationResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    authenticatedValidationResults.has(value)
  );
}

export interface TraitMappingCatalog {
  hasMapping(mappingVersion: string, optionId: string): boolean;
}

export interface PublicationVersionRegistry {
  hasPublished(contentVersion: string): boolean;
}

export interface PublicationValidationOptions {
  readonly supportedSchemaVersion: string;
  readonly expectedContentVersion: string;
  readonly expectedLocale: 'en';
  readonly traitMappings: TraitMappingCatalog;
  readonly versionRegistry?: PublicationVersionRegistry;
  readonly firstPersonMeaningValidator?: (fact: FactRecord) => boolean;
  readonly familySafetyValidator?: (text: string) => boolean;
  readonly technicalLanguageValidator?: (text: string) => boolean;
}

const UNSAFE_ENCOURAGEMENT =
  /\b(?:go ahead and|you should|try to|please|can safely)\b.{0,30}\b(?:touch|pet|feed|approach|call to|startle|cross (?:the )?barrier)\b/i;

function defaultFamilySafe(text: string): boolean {
  return !UNSAFE_ENCOURAGEMENT.test(text);
}

const FIRST_PERSON_STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'can', 'i', 'in', 'is', 'it',
  'me', 'my', 'of', 'on', 'the', 'to', 'we', 'you',
]);

function meaningTokens(text: string): Set<string> {
  return new Set(
    text
      .normalize('NFKC')
      .toLocaleLowerCase('en')
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((token) => token.length > 1 && !FIRST_PERSON_STOP_WORDS.has(token)) ?? [],
  );
}

function defaultFirstPersonMeaning(fact: FactRecord): boolean {
  const firstPerson = fact.variants.firstPerson;
  if (firstPerson === undefined) return true;
  const general = meaningTokens(fact.variants.general.text);
  const first = meaningTokens(firstPerson.text);
  if (general.size === 0) return false;
  let overlap = 0;
  for (const token of general) if (first.has(token)) overlap += 1;
  return overlap / general.size >= 0.5;
}

function localizedText(exhibit: ExhibitContentBundle): LocalizedText[] {
  const entries: LocalizedText[] = [
    exhibit.commonName,
    exhibit.behavioralQuestion.promptGeneral,
    ...exhibit.behavioralQuestion.options.map((option) => option.label),
    ...exhibit.safeTopicSuggestions.map((topic) => topic.label),
  ];
  if (exhibit.behavioralQuestion.promptEnthusiast !== undefined) {
    entries.push(exhibit.behavioralQuestion.promptEnthusiast);
  }
  for (const fact of exhibit.facts) {
    entries.push(fact.variants.general);
    if (fact.variants.enthusiast !== undefined) entries.push(fact.variants.enthusiast);
    if (fact.variants.firstPerson !== undefined) entries.push(fact.variants.firstPerson);
  }
  return entries;
}

/** Performs semantic publication checks after the shared Zod shape contracts. */
export function validateCuratorPublication(
  exhibitInputs: readonly unknown[],
  wrapperInput: unknown,
  options: PublicationValidationOptions,
): PublicationValidationResult {
  const issues: PublicationValidationIssue[] = [];
  const exhibits: ExhibitContentBundle[] = [];
  for (const [index, input] of exhibitInputs.entries()) {
    const parsed = ExhibitContentBundleSchema.safeParse(input);
    if (!parsed.success) {
      issues.push({ code: 'INVALID_BUNDLE', path: `exhibits[${index}]`, message: parsed.error.message });
    } else {
      exhibits.push(parsed.data);
    }
  }
  const parsedWrappers = ChatWrapperBundleSchema.safeParse(wrapperInput);
  if (!parsedWrappers.success) {
    issues.push({ code: 'INVALID_BUNDLE', path: 'wrappers', message: parsedWrappers.error.message });
  }
  if (issues.length > 0 || !parsedWrappers.success) {
    return Object.freeze({ valid: false, issues: Object.freeze(issues) });
  }
  const wrappers = parsedWrappers.data;
  if (options.versionRegistry?.hasPublished(options.expectedContentVersion) === true) {
    issues.push({ code: 'MUTABLE_OUTPUT', path: 'contentVersion', message: 'Published versions cannot be overwritten' });
  }

  const ids = new Set<string>();
  const localeEntries: LocalizedText[] = [];
  const safe = options.familySafetyValidator ?? defaultFamilySafe;
  const technicalLanguage = options.technicalLanguageValidator ?? (() => true);
  const meaning = options.firstPersonMeaningValidator ?? defaultFirstPersonMeaning;
  const checkId = (id: string, path: string) => {
    if (ids.has(id)) issues.push({ code: 'DUPLICATE_ID', path, message: `Duplicate immutable ID: ${id}` });
    ids.add(id);
  };

  for (const [index, exhibit] of exhibits.entries()) {
    const path = `exhibits[${index}]`;
    if (
      exhibit.contentVersion !== options.expectedContentVersion ||
      exhibit.locale !== options.expectedLocale ||
      !isSchemaVersionCompatible(exhibit.schemaVersion, options.supportedSchemaVersion)
    ) {
      issues.push({ code: 'SCOPE_MISMATCH', path, message: 'Publication scope is incompatible' });
    }
    if (exhibit.status !== 'APPROVED' || exhibit.retiredAt !== undefined) {
      issues.push({ code: 'NOT_APPROVED', path, message: 'Exhibit must be active and approved' });
    }
    checkId(exhibit.exhibitId, `${path}.exhibitId`);
    checkId(exhibit.animalId, `${path}.animalId`);
    const facts = new Map(exhibit.facts.map((fact) => [fact.factId, fact]));
    if (!facts.has(exhibit.leadFactId)) {
      issues.push({ code: 'MISSING_REFERENCE', path: `${path}.leadFactId`, message: 'Lead fact does not exist' });
    }
    if (!facts.has(exhibit.behavioralQuestion.learningFactId)) {
      issues.push({ code: 'MISSING_REFERENCE', path: `${path}.behavioralQuestion.learningFactId`, message: 'Question learning fact does not exist' });
    }
    checkId(exhibit.behavioralQuestion.questionId, `${path}.behavioralQuestion.questionId`);
    if (exhibit.behavioralQuestion.status !== 'APPROVED') {
      issues.push({ code: 'NOT_APPROVED', path: `${path}.behavioralQuestion`, message: 'Question must be approved' });
    }
    for (const [factIndex, fact] of exhibit.facts.entries()) {
      checkId(fact.factId, `${path}.facts[${factIndex}].factId`);
      if (fact.status !== 'APPROVED' || fact.curatorId === fact.reviewerId) issues.push({ code: 'NOT_APPROVED', path: `${path}.facts[${factIndex}]`, message: 'Fact must have independent curator approval' });
      if (!meaning(fact)) issues.push({ code: 'FIRST_PERSON_MEANING_CHANGED', path: `${path}.facts[${factIndex}].variants.firstPerson`, message: 'First-person variant does not preserve approved meaning' });
      for (const text of [
        fact.variants.general,
        ...(fact.variants.enthusiast === undefined ? [] : [fact.variants.enthusiast]),
        ...(fact.variants.firstPerson === undefined ? [] : [fact.variants.firstPerson]),
      ]) {
        if (!safe(text.text)) issues.push({ code: 'UNSAFE_LANGUAGE', path: `${path}.facts[${factIndex}].variants`, message: 'Fact contains unsafe encouragement' });
        if (!technicalLanguage(text.text)) issues.push({ code: 'UNEXPLAINED_TECHNICAL_TERM', path: `${path}.facts[${factIndex}].variants`, message: 'Technical language lacks an approved plain-language explanation' });
      }
    }
    for (const [optionIndex, option] of exhibit.behavioralQuestion.options.entries()) {
      checkId(option.optionId, `${path}.behavioralQuestion.options[${optionIndex}].optionId`);
      if (!options.traitMappings.hasMapping(exhibit.behavioralQuestion.traitMappingVersion, option.optionId)) {
        issues.push({ code: 'INCOMPLETE_MAPPING', path: `${path}.behavioralQuestion.options[${optionIndex}]`, message: 'Question option has no approved trait mapping' });
      }
    }
    localeEntries.push(...localizedText(exhibit));
  }

  if (
    wrappers.contentVersion !== options.expectedContentVersion ||
    wrappers.locale !== options.expectedLocale ||
    !isSchemaVersionCompatible(wrappers.schemaVersion, options.supportedSchemaVersion)
  ) {
    issues.push({ code: 'SCOPE_MISMATCH', path: 'wrappers', message: 'Wrapper scope is incompatible' });
  }
  const coveredModes = new Set<string>();
  for (const [index, wrapper] of wrappers.wrappers.entries()) {
    checkId(wrapper.wrapperId, `wrappers[${index}].wrapperId`);
    localeEntries.push(wrapper.text);
    for (const mode of wrapper.allowedModes) coveredModes.add(mode);
    if (wrapper.status !== 'APPROVED' || wrapper.curatorId === wrapper.reviewerId) {
      issues.push({ code: 'UNREVIEWED_WRAPPER', path: `wrappers[${index}]`, message: 'Wrapper must have independent approval' });
    }
    if (!safe(wrapper.text.text)) issues.push({ code: 'UNSAFE_LANGUAGE', path: `wrappers[${index}].text`, message: 'Wrapper contains unsafe encouragement' });
    if (!technicalLanguage(wrapper.text.text)) issues.push({ code: 'UNEXPLAINED_TECHNICAL_TERM', path: `wrappers[${index}].text`, message: 'Technical language lacks an approved plain-language explanation' });
  }
  for (const mode of ['DIRECT', 'CLOSEST', 'UNAVAILABLE', 'SAFETY_REDIRECT']) {
    if (!coveredModes.has(mode)) issues.push({ code: 'MISSING_WRAPPER_MODE', path: 'wrappers', message: `No approved wrapper covers ${mode}` });
  }
  try {
    createEnglishLocaleCatalog(localeEntries);
  } catch (error) {
    issues.push({ code: 'LOCALE_INCOMPLETE', path: 'locale', message: error instanceof Error ? error.message : 'Locale catalog is invalid' });
  }

  if (issues.length > 0) return Object.freeze({ valid: false, issues: Object.freeze(issues) });
  const result: ValidPublicationValidationResult = Object.freeze({
    valid: true,
    exhibits: Object.freeze(exhibits),
    wrappers: Object.freeze(wrappers),
  });
  authenticatedValidationResults.add(result);
  return result;
}
