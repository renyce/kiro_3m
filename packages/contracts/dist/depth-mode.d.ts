import { z } from 'zod';
import { type BehavioralQuestionRecord, type DepthMode, type FactRecord, type LocalizedText } from './companion-chat.js';
/** A depth preference can only be created from a guest's explicit selection. */
export declare const ExplicitDepthPreferenceSchema: z.ZodReadonly<z.ZodObject<{
    mode: z.ZodEnum<{
        ENTHUSIAST: "ENTHUSIAST";
        GENERAL: "GENERAL";
    }>;
    selectedByGuest: z.ZodLiteral<true>;
}, z.core.$strict>>;
export type ExplicitDepthPreference = z.infer<typeof ExplicitDepthPreferenceSchema>;
export declare const ApprovedTechnicalTermSchema: z.ZodReadonly<z.ZodObject<{
    termId: z.ZodString;
    locale: z.ZodLiteral<"en">;
    displayWithPlainLanguageExplanation: z.ZodOptional<z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>>;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
}, z.core.$strict>>;
export type ApprovedTechnicalTerm = z.infer<typeof ApprovedTechnicalTermSchema>;
export interface ApprovedDepthInput {
    readonly preference?: ExplicitDepthPreference;
    /** True only for a deliberate request to open approved deeper sensitive content. */
    readonly deliberateSensitiveDepthRequest?: boolean;
}
/** Defaults to GENERAL and has no input from age, reading level, or inferred traits. */
export declare function resolveApprovedDepth(input?: ApprovedDepthInput): DepthMode;
export interface SelectedFactVariant {
    readonly variant: 'general' | 'enthusiast';
    readonly text: LocalizedText;
}
/** Selects an exact approved variant, falling back to GENERAL when deeper text is absent. */
export declare function selectApprovedFactVariant(fact: FactRecord, depth: DepthMode): SelectedFactVariant;
/** Behavioral prompts follow the same explicit depth rule as factual fragments. */
export declare function selectApprovedQuestionPrompt(question: BehavioralQuestionRecord, depth: DepthMode): LocalizedText;
/** First-person text is returned only as an exact approved editorial variant. */
export declare function selectApprovedFirstPersonVariant(fact: FactRecord): LocalizedText | undefined;
/** Omits a technical term unless a complete approved plain-language display exists. */
export declare function selectApprovedTechnicalTermDisplay(record: ApprovedTechnicalTerm): LocalizedText | undefined;
//# sourceMappingURL=depth-mode.d.ts.map