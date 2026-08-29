import { z } from 'zod';

import {
  ContentVersionSchema,
  ImmutableContentRecordIdSchema,
  SchemaVersionSchema,
} from './content-versioning.js';

/**
 * MVP publishes English only. Keeping locale on every guest-facing content
 * record prevents an eventual multilingual client from mixing locales.
 */
export const ContentLocaleSchema = z.literal('en');
export type ContentLocale = z.infer<typeof ContentLocaleSchema>;

export const ApprovalStatusSchema = z.enum([
  'DRAFT',
  'IN_REVIEW',
  'APPROVED',
  'RETIRED',
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const DepthModeSchema = z.enum(['GENERAL', 'ENTHUSIAST']);
export type DepthMode = z.infer<typeof DepthModeSchema>;

export const ChatResponseModeSchema = z.enum([
  'DIRECT',
  'CLOSEST',
  'UNAVAILABLE',
  'SAFETY_REDIRECT',
]);
export type ChatResponseMode = z.infer<typeof ChatResponseModeSchema>;

export const FactVariantNameSchema = z.enum([
  'general',
  'enthusiast',
  'firstPerson',
]);
export type FactVariantName = z.infer<typeof FactVariantNameSchema>;

const IdentifierSchema = z.string().trim().min(1).max(256);
const LocaleKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .regex(
    /^[a-z][A-Za-z0-9]*(?:[._-][A-Za-z0-9]+)+$/,
    'Locale keys must be namespaced, for example exhibit.otter.commonName',
  );
const IsoDateTimeSchema = z.iso.datetime({ offset: true });

/** A keyed, locale-tagged unit of approved guest-facing text. */
export const LocalizedTextSchema = z
  .object({
    key: LocaleKeySchema,
    locale: ContentLocaleSchema,
    text: z.string().trim().min(1),
  })
  .strict();
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

export const SourceCitationSchema = z
  .object({
    title: z.string().trim().min(1),
    uri: z.url().optional(),
    publisher: z.string().trim().min(1),
    accessedAt: IsoDateTimeSchema,
  })
  .strict();
export type SourceCitation = z.infer<typeof SourceCitationSchema>;

export const FactVariantsSchema = z
  .object({
    general: LocalizedTextSchema,
    enthusiast: LocalizedTextSchema.optional(),
    firstPerson: LocalizedTextSchema.optional(),
  })
  .strict();
export type FactVariants = z.infer<typeof FactVariantsSchema>;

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
export type FactRecord = z.infer<typeof FactRecordSchema>;

export const BehavioralQuestionOptionSchema = z
  .object({
    optionId: ImmutableContentRecordIdSchema,
    label: LocalizedTextSchema,
  })
  .strict();
export type BehavioralQuestionOption = z.infer<
  typeof BehavioralQuestionOptionSchema
>;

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
export type BehavioralQuestionRecord = z.infer<
  typeof BehavioralQuestionRecordSchema
>;

export const TopicSuggestionSchema = z
  .object({
    topicKey: LocaleKeySchema,
    label: LocalizedTextSchema,
  })
  .strict();
export type TopicSuggestion = z.infer<typeof TopicSuggestionSchema>;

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
export type ChatWrapperRecord = z.infer<typeof ChatWrapperRecordSchema>;

export const ChatWrapperBundleSchema = z
  .object({
    schemaVersion: SchemaVersionSchema,
    contentVersion: ContentVersionSchema,
    locale: ContentLocaleSchema,
    wrappers: z.array(ChatWrapperRecordSchema).min(1),
  })
  .strict();
export type ChatWrapperBundle = z.infer<typeof ChatWrapperBundleSchema>;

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
export type ExhibitContentBundle = z.infer<typeof ExhibitContentBundleSchema>;

export const CuratedChatFragmentSchema = z
  .object({
    factId: ImmutableContentRecordIdSchema,
    variant: FactVariantNameSchema,
    locale: ContentLocaleSchema,
    textKey: LocaleKeySchema,
    exactText: z.string().trim().min(1),
  })
  .strict();
export type CuratedChatFragment = z.infer<typeof CuratedChatFragmentSchema>;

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
export type CuratedChatResponse = z.infer<typeof CuratedChatResponseSchema>;
