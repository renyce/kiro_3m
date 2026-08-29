import { type ChatWrapperBundle, type ExhibitContentBundle, type FactRecord } from './companion-chat.js';
export type PublicationValidationCode = 'INVALID_BUNDLE' | 'SCOPE_MISMATCH' | 'NOT_APPROVED' | 'DUPLICATE_ID' | 'MISSING_REFERENCE' | 'INCOMPLETE_MAPPING' | 'LOCALE_INCOMPLETE' | 'FIRST_PERSON_MEANING_CHANGED' | 'UNSAFE_LANGUAGE' | 'UNREVIEWED_WRAPPER' | 'MISSING_WRAPPER_MODE' | 'UNEXPLAINED_TECHNICAL_TERM' | 'MUTABLE_OUTPUT';
export interface PublicationValidationIssue {
    readonly code: PublicationValidationCode;
    readonly path: string;
    readonly message: string;
}
export type PublicationValidationResult = {
    readonly valid: true;
    readonly exhibits: readonly ExhibitContentBundle[];
    readonly wrappers: ChatWrapperBundle;
} | {
    readonly valid: false;
    readonly issues: readonly PublicationValidationIssue[];
};
export type ValidPublicationValidationResult = Extract<PublicationValidationResult, {
    readonly valid: true;
}>;
/** True only for a successful result created by validateCuratorPublication in this process. */
export declare function isAuthenticatedPublicationValidation(value: unknown): value is ValidPublicationValidationResult;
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
/** Performs semantic publication checks after the shared Zod shape contracts. */
export declare function validateCuratorPublication(exhibitInputs: readonly unknown[], wrapperInput: unknown, options: PublicationValidationOptions): PublicationValidationResult;
//# sourceMappingURL=publication-validation.d.ts.map