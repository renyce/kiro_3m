import { type ContentLocale, type FactRecord, type FactVariantName, type LocalizedText } from './companion-chat.js';
export declare const DEFAULT_CONTENT_LOCALE: ContentLocale;
export type LocalizationIssue = 'UNSUPPORTED_LOCALE' | 'LOCALE_MISMATCH' | 'INVALID_LOCALIZED_TEXT' | 'DUPLICATE_LOCALE_KEY' | 'MISSING_LOCALE_KEY' | 'MISSING_FACT_VARIANT';
export declare class LocalizationError extends Error {
    readonly issue: LocalizationIssue;
    readonly key: string | undefined;
    readonly expectedLocale: string | undefined;
    readonly actualLocale: string | undefined;
    constructor(issue: LocalizationIssue, message: string, details?: {
        readonly key?: string | undefined;
        readonly expectedLocale?: string | undefined;
        readonly actualLocale?: string | undefined;
    });
}
export interface EnglishLocaleCatalog {
    readonly locale: ContentLocale;
    readonly entries: Readonly<Record<string, LocalizedText>>;
}
export interface MissingLocaleKeyValidation {
    readonly valid: boolean;
    readonly missingKeys: readonly string[];
}
/**
 * Builds the immutable English lookup used by online and cached content.
 * Entries from another locale are rejected instead of being retained as a
 * possible fallback.
 */
export declare function createEnglishLocaleCatalog(entries: readonly unknown[]): EnglishLocaleCatalog;
/** Reports every required key that is absent, once and in request order. */
export declare function validateRequiredLocaleKeys(catalog: EnglishLocaleCatalog, requiredKeys: readonly string[]): MissingLocaleKeyValidation;
export declare function assertRequiredLocaleKeys(catalog: EnglishLocaleCatalog, requiredKeys: readonly string[]): void;
/** Resolves only an exact key in the exact requested locale. */
export declare function resolveLocaleKey(catalog: EnglishLocaleCatalog, key: string, requestedLocale?: string): LocalizedText;
/**
 * Resolves a requested approved factual variant without substituting another
 * variant or locale. Missing enthusiast/first-person text therefore fails
 * closed rather than falling back to general English or another language.
 */
export declare function resolveFactualFragment(fact: FactRecord, variant: FactVariantName, requestedLocale?: string): LocalizedText;
//# sourceMappingURL=localization.d.ts.map