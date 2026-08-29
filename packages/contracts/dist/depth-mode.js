import { z } from 'zod';
import { ApprovalStatusSchema, ContentLocaleSchema, DepthModeSchema, LocalizedTextSchema, } from './companion-chat.js';
import { ImmutableContentRecordIdSchema } from './content-versioning.js';
/** A depth preference can only be created from a guest's explicit selection. */
export const ExplicitDepthPreferenceSchema = z
    .object({
    mode: DepthModeSchema,
    selectedByGuest: z.literal(true),
})
    .strict()
    .readonly();
export const ApprovedTechnicalTermSchema = z
    .object({
    termId: ImmutableContentRecordIdSchema,
    locale: ContentLocaleSchema,
    /** Complete, curator-approved text containing the term and its explanation. */
    displayWithPlainLanguageExplanation: LocalizedTextSchema.optional(),
    status: ApprovalStatusSchema,
})
    .strict()
    .readonly();
/** Defaults to GENERAL and has no input from age, reading level, or inferred traits. */
export function resolveApprovedDepth(input = {}) {
    if (input.deliberateSensitiveDepthRequest === true)
        return 'ENTHUSIAST';
    return input.preference === undefined
        ? 'GENERAL'
        : ExplicitDepthPreferenceSchema.parse(input.preference).mode;
}
/** Selects an exact approved variant, falling back to GENERAL when deeper text is absent. */
export function selectApprovedFactVariant(fact, depth) {
    if (fact.status !== 'APPROVED') {
        throw new Error('Fact variant selection requires approved content');
    }
    const parsedDepth = DepthModeSchema.parse(depth);
    if (parsedDepth === 'ENTHUSIAST' && fact.variants.enthusiast !== undefined) {
        return Object.freeze({ variant: 'enthusiast', text: fact.variants.enthusiast });
    }
    return Object.freeze({ variant: 'general', text: fact.variants.general });
}
/** Behavioral prompts follow the same explicit depth rule as factual fragments. */
export function selectApprovedQuestionPrompt(question, depth) {
    if (question.status !== 'APPROVED') {
        throw new Error('Question prompt selection requires approved content');
    }
    const parsedDepth = DepthModeSchema.parse(depth);
    return parsedDepth === 'ENTHUSIAST' && question.promptEnthusiast !== undefined
        ? question.promptEnthusiast
        : question.promptGeneral;
}
/** First-person text is returned only as an exact approved editorial variant. */
export function selectApprovedFirstPersonVariant(fact) {
    return fact.status === 'APPROVED' ? fact.variants.firstPerson : undefined;
}
/** Omits a technical term unless a complete approved plain-language display exists. */
export function selectApprovedTechnicalTermDisplay(record) {
    const parsed = ApprovedTechnicalTermSchema.parse(record);
    return parsed.status === 'APPROVED'
        ? parsed.displayWithPlainLanguageExplanation
        : undefined;
}
//# sourceMappingURL=depth-mode.js.map