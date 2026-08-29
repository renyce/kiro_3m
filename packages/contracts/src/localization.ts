import {
  ContentLocaleSchema,
  LocalizedTextSchema,
  type ContentLocale,
  type FactRecord,
  type FactVariantName,
  type LocalizedText,
} from './companion-chat.js';

export const DEFAULT_CONTENT_LOCALE: ContentLocale = 'en';

export type LocalizationIssue =
  | 'UNSUPPORTED_LOCALE'
  | 'LOCALE_MISMATCH'
  | 'INVALID_LOCALIZED_TEXT'
  | 'DUPLICATE_LOCALE_KEY'
  | 'MISSING_LOCALE_KEY'
  | 'MISSING_FACT_VARIANT';

export class LocalizationError extends Error {
  readonly issue: LocalizationIssue;
  readonly key: string | undefined;
  readonly expectedLocale: string | undefined;
  readonly actualLocale: string | undefined;

  constructor(
    issue: LocalizationIssue,
    message: string,
    details: {
      readonly key?: string | undefined;
      readonly expectedLocale?: string | undefined;
      readonly actualLocale?: string | undefined;
    } = {},
  ) {
    super(message);
    this.name = 'LocalizationError';
    this.issue = issue;
    this.key = details.key;
    this.expectedLocale = details.expectedLocale;
    this.actualLocale = details.actualLocale;
  }
}

export interface EnglishLocaleCatalog {
  readonly locale: ContentLocale;
  readonly entries: Readonly<Record<string, LocalizedText>>;
}

export interface MissingLocaleKeyValidation {
  readonly valid: boolean;
  readonly missingKeys: readonly string[];
}

function assertSupportedLocale(locale: string): asserts locale is ContentLocale {
  if (!ContentLocaleSchema.safeParse(locale).success) {
    throw new LocalizationError(
      'UNSUPPORTED_LOCALE',
      `Unsupported content locale: ${locale}`,
      {
        expectedLocale: DEFAULT_CONTENT_LOCALE,
        actualLocale: locale,
      },
    );
  }
}

function readLocale(value: unknown): string | undefined {
  if (typeof value !== 'object' || value === null || !('locale' in value)) {
    return undefined;
  }

  return typeof value.locale === 'string' ? value.locale : undefined;
}

/**
 * Builds the immutable English lookup used by online and cached content.
 * Entries from another locale are rejected instead of being retained as a
 * possible fallback.
 */
export function createEnglishLocaleCatalog(
  entries: readonly unknown[],
): EnglishLocaleCatalog {
  const catalog = Object.create(null) as Record<string, LocalizedText>;

  for (const candidate of entries) {
    const candidateLocale = readLocale(candidate);
    if (
      candidateLocale !== undefined &&
      candidateLocale !== DEFAULT_CONTENT_LOCALE
    ) {
      throw new LocalizationError(
        'LOCALE_MISMATCH',
        `English catalog cannot contain ${candidateLocale} content`,
        {
          expectedLocale: DEFAULT_CONTENT_LOCALE,
          actualLocale: candidateLocale,
        },
      );
    }

    const parsed = LocalizedTextSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new LocalizationError(
        'INVALID_LOCALIZED_TEXT',
        'Locale catalog entry is not valid localized text',
        {
          expectedLocale: DEFAULT_CONTENT_LOCALE,
          ...(candidateLocale === undefined
            ? {}
            : { actualLocale: candidateLocale }),
        },
      );
    }

    if (Object.hasOwn(catalog, parsed.data.key)) {
      throw new LocalizationError(
        'DUPLICATE_LOCALE_KEY',
        `Duplicate locale key: ${parsed.data.key}`,
        { key: parsed.data.key },
      );
    }

    catalog[parsed.data.key] = Object.freeze(parsed.data);
  }

  return Object.freeze({
    locale: DEFAULT_CONTENT_LOCALE,
    entries: Object.freeze(catalog),
  });
}

/** Reports every required key that is absent, once and in request order. */
export function validateRequiredLocaleKeys(
  catalog: EnglishLocaleCatalog,
  requiredKeys: readonly string[],
): MissingLocaleKeyValidation {
  assertSupportedLocale(catalog.locale);

  const missingKeys = [...new Set(requiredKeys)].filter(
    (key) => !Object.hasOwn(catalog.entries, key),
  );

  return Object.freeze({
    valid: missingKeys.length === 0,
    missingKeys: Object.freeze(missingKeys),
  });
}

export function assertRequiredLocaleKeys(
  catalog: EnglishLocaleCatalog,
  requiredKeys: readonly string[],
): void {
  const validation = validateRequiredLocaleKeys(catalog, requiredKeys);
  if (!validation.valid) {
    throw new LocalizationError(
      'MISSING_LOCALE_KEY',
      `Missing locale keys: ${validation.missingKeys.join(', ')}`,
      validation.missingKeys[0] === undefined
        ? {}
        : { key: validation.missingKeys[0] },
    );
  }
}

/** Resolves only an exact key in the exact requested locale. */
export function resolveLocaleKey(
  catalog: EnglishLocaleCatalog,
  key: string,
  requestedLocale: string = DEFAULT_CONTENT_LOCALE,
): LocalizedText {
  assertSupportedLocale(requestedLocale);

  if (catalog.locale !== requestedLocale) {
    throw new LocalizationError(
      'LOCALE_MISMATCH',
      `Catalog locale ${catalog.locale} does not match ${requestedLocale}`,
      {
        key,
        expectedLocale: requestedLocale,
        actualLocale: catalog.locale,
      },
    );
  }

  const localized = catalog.entries[key];
  if (localized === undefined) {
    throw new LocalizationError(
      'MISSING_LOCALE_KEY',
      `Missing ${requestedLocale} locale key: ${key}`,
      { key, expectedLocale: requestedLocale },
    );
  }

  if (localized.locale !== requestedLocale) {
    throw new LocalizationError(
      'LOCALE_MISMATCH',
      `Locale key ${key} is ${localized.locale}, not ${requestedLocale}`,
      {
        key,
        expectedLocale: requestedLocale,
        actualLocale: localized.locale,
      },
    );
  }

  return localized;
}

/**
 * Resolves a requested approved factual variant without substituting another
 * variant or locale. Missing enthusiast/first-person text therefore fails
 * closed rather than falling back to general English or another language.
 */
export function resolveFactualFragment(
  fact: FactRecord,
  variant: FactVariantName,
  requestedLocale: string = DEFAULT_CONTENT_LOCALE,
): LocalizedText {
  assertSupportedLocale(requestedLocale);

  const localized = fact.variants[variant];
  if (localized === undefined) {
    throw new LocalizationError(
      'MISSING_FACT_VARIANT',
      `Fact ${fact.factId} has no approved ${variant} variant`,
      { key: `${fact.factId}.${variant}`, expectedLocale: requestedLocale },
    );
  }

  if (localized.locale !== requestedLocale) {
    throw new LocalizationError(
      'LOCALE_MISMATCH',
      `Fact ${fact.factId} ${variant} variant is ${localized.locale}, not ${requestedLocale}`,
      {
        key: localized.key,
        expectedLocale: requestedLocale,
        actualLocale: localized.locale,
      },
    );
  }

  const parsed = LocalizedTextSchema.safeParse(localized);
  if (!parsed.success) {
    throw new LocalizationError(
      'INVALID_LOCALIZED_TEXT',
      `Fact ${fact.factId} ${variant} variant is invalid`,
      {
        key: localized.key,
        expectedLocale: requestedLocale,
        actualLocale: localized.locale,
      },
    );
  }

  return parsed.data;
}
