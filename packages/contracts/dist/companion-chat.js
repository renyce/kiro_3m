import { z } from 'zod';
import { ContentVersionSchema, ImmutableContentRecordIdSchema, SchemaVersionSchema, } from './content-versioning.js';
/**
 * MVP publishes English only. Keeping locale on every guest-facing content
 * record prevents an eventual multilingual client from mixing locales.
 */
export const ContentLocaleSchema = z.literal('en');
export const ApprovalStatusSchema = z.enum([
    'DRAFT',
    'IN_REVIEW',
    'APPROVED',
    'RETIRED',
]);
export const DepthModeSchema = z.enum(['GENERAL', 'ENTHUSIAST']);
export const ChatResponseModeSchema = z.enum([
    'DIRECT',
    'CLOSEST',
    'UNAVAILABLE',
    'SAFETY_REDIRECT',
]);
export const FactVariantNameSchema = z.enum([
    'general',
    'enthusiast',
    'firstPerson',
]);
const IdentifierSchema = z.string().trim().min(1).max(256);
const LocaleKeySchema = z
    .string()
    .trim()
    .min(1)
    .max(256)
    .regex(/^[a-z][A-Za-z0-9]*(?:[._-][A-Za-z0-9]+)+$/, 'Locale keys must be namespaced, for example exhibit.otter.commonName');
const IsoDateTimeSchema = z.iso.datetime({ offset: true });
/** A keyed, locale-tagged unit of approved guest-facing text. */
export const LocalizedTextSchema = z
    .object({
    key: LocaleKeySchema,
    locale: ContentLocaleSchema,
    text: z.string().trim().min(1),
})
    .strict();
export const SourceCitationSchema = z
    .object({
    title: z.string().trim().min(1),
    uri: z.url().optional(),
    publisher: z.string().trim().min(1),
    accessedAt: IsoDateTimeSchema,
})
    .strict();
export const FactVariantsSchema = z
    .object({
    general: LocalizedTextSchema,
    enthusiast: LocalizedTextSchema.optional(),
    firstPerson: LocalizedTextSchema.optional(),
})
    .strict();
export const FactRecordSchema = z
    .object({
    factId: ImmutableContentRecordIdSchema,
    topics: z.array(IdentifierSchema).min(1),
    intents: z.array(IdentifierSchema).min(1),
    variants: FactVariantsSchema,
    embedding: z.array(z.number().finite()).min(1).optional(),
    source: SourceCitationSchema,
    curatorId: IdentifierSchema,
    reviewerId: IdentifierSchema,
    approvedAt: IsoDateTimeSchema,
    status: ApprovalStatusSchema,
})
    .strict();
export const BehavioralQuestionOptionSchema = z
    .object({
    optionId: ImmutableContentRecordIdSchema,
    label: LocalizedTextSchema,
})
    .strict();
export const BehavioralQuestionRecordSchema = z
    .object({
    questionId: ImmutableContentRecordIdSchema,
    learningFactId: ImmutableContentRecordIdSchema,
    promptGeneral: LocalizedTextSchema,
    promptEnthusiast: LocalizedTextSchema.optional(),
    options: z.array(BehavioralQuestionOptionSchema).min(2),
    traitMappingVersion: ContentVersionSchema,
    status: ApprovalStatusSchema,
})
    .strict();
export const TopicSuggestionSchema = z
    .object({
    topicKey: LocaleKeySchema,
    label: LocalizedTextSchema,
})
    .strict();
/**
 * A reviewed, non-factual wrapper. Publication validation is responsible for
 * verifying that the text contains no animal claims and is approved.
 */
export const ChatWrapperRecordSchema = z
    .object({
    wrapperId: ImmutableContentRecordIdSchema,
    locale: ContentLocaleSchema,
    text: LocalizedTextSchema,
    allowedModes: z.array(ChatResponseModeSchema).min(1),
    curatorId: IdentifierSchema,
    reviewerId: IdentifierSchema,
    approvedAt: IsoDateTimeSchema,
    status: ApprovalStatusSchema,
})
    .strict();
export const ChatWrapperBundleSchema = z
    .object({
    schemaVersion: SchemaVersionSchema,
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
    wrappers: z.array(ChatWrapperRecordSchema).min(1),
})
    .strict();
export const ExhibitContentBundleSchema = z
    .object({
    schemaVersion: SchemaVersionSchema,
    contentVersion: ContentVersionSchema,
    exhibitId: ImmutableContentRecordIdSchema,
    animalId: ImmutableContentRecordIdSchema,
    opaqueExhibitCode: IdentifierSchema,
    locale: ContentLocaleSchema,
    commonName: LocalizedTextSchema,
    status: ApprovalStatusSchema,
    effectiveAt: IsoDateTimeSchema,
    retiredAt: IsoDateTimeSchema.optional(),
    leadFactId: ImmutableContentRecordIdSchema,
    facts: z.array(FactRecordSchema).min(1),
    behavioralQuestion: BehavioralQuestionRecordSchema,
    safeTopicSuggestions: z.array(TopicSuggestionSchema),
    sourceManifestHash: z.string().trim().min(1),
})
    .strict();
export const CuratedChatFragmentSchema = z
    .object({
    factId: ImmutableContentRecordIdSchema,
    variant: FactVariantNameSchema,
    locale: ContentLocaleSchema,
    textKey: LocaleKeySchema,
    exactText: z.string().trim().min(1),
})
    .strict();
/** Structured output only; clients never render free-form model prose. */
export const CuratedChatResponseSchema = z
    .object({
    requestId: IdentifierSchema,
    exhibitId: ImmutableContentRecordIdSchema,
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
    mode: ChatResponseModeSchema,
    wrapperId: ImmutableContentRecordIdSchema,
    fragments: z.array(CuratedChatFragmentSchema),
    suggestedTopicKeys: z.array(LocaleKeySchema),
    expiresAt: IsoDateTimeSchema,
})
    .strict();
//# sourceMappingURL=companion-chat.js.map