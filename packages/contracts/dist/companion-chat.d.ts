import { z } from 'zod';
/**
 * MVP publishes English only. Keeping locale on every guest-facing content
 * record prevents an eventual multilingual client from mixing locales.
 */
export declare const ContentLocaleSchema: z.ZodLiteral<"en">;
export type ContentLocale = z.infer<typeof ContentLocaleSchema>;
export declare const ApprovalStatusSchema: z.ZodEnum<{
    APPROVED: "APPROVED";
    DRAFT: "DRAFT";
    IN_REVIEW: "IN_REVIEW";
    RETIRED: "RETIRED";
}>;
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;
export declare const DepthModeSchema: z.ZodEnum<{
    ENTHUSIAST: "ENTHUSIAST";
    GENERAL: "GENERAL";
}>;
export type DepthMode = z.infer<typeof DepthModeSchema>;
export declare const ChatResponseModeSchema: z.ZodEnum<{
    CLOSEST: "CLOSEST";
    DIRECT: "DIRECT";
    SAFETY_REDIRECT: "SAFETY_REDIRECT";
    UNAVAILABLE: "UNAVAILABLE";
}>;
export type ChatResponseMode = z.infer<typeof ChatResponseModeSchema>;
export declare const FactVariantNameSchema: z.ZodEnum<{
    enthusiast: "enthusiast";
    firstPerson: "firstPerson";
    general: "general";
}>;
export type FactVariantName = z.infer<typeof FactVariantNameSchema>;
/** A keyed, locale-tagged unit of approved guest-facing text. */
export declare const LocalizedTextSchema: z.ZodObject<{
    key: z.ZodString;
    locale: z.ZodLiteral<"en">;
    text: z.ZodString;
}, z.core.$strict>;
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;
export declare const SourceCitationSchema: z.ZodObject<{
    title: z.ZodString;
    uri: z.ZodOptional<z.ZodURL>;
    publisher: z.ZodString;
    accessedAt: z.ZodISODateTime;
}, z.core.$strict>;
export type SourceCitation = z.infer<typeof SourceCitationSchema>;
export declare const FactVariantsSchema: z.ZodObject<{
    general: z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>;
    enthusiast: z.ZodOptional<z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>>;
    firstPerson: z.ZodOptional<z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type FactVariants = z.infer<typeof FactVariantsSchema>;
export declare const FactRecordSchema: z.ZodObject<{
    factId: z.ZodString;
    topics: z.ZodArray<z.ZodString>;
    intents: z.ZodArray<z.ZodString>;
    variants: z.ZodObject<{
        general: z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>;
        enthusiast: z.ZodOptional<z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>>;
        firstPerson: z.ZodOptional<z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    embedding: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    source: z.ZodObject<{
        title: z.ZodString;
        uri: z.ZodOptional<z.ZodURL>;
        publisher: z.ZodString;
        accessedAt: z.ZodISODateTime;
    }, z.core.$strict>;
    curatorId: z.ZodString;
    reviewerId: z.ZodString;
    approvedAt: z.ZodISODateTime;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
}, z.core.$strict>;
export type FactRecord = z.infer<typeof FactRecordSchema>;
export declare const BehavioralQuestionOptionSchema: z.ZodObject<{
    optionId: z.ZodString;
    label: z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>;
export type BehavioralQuestionOption = z.infer<typeof BehavioralQuestionOptionSchema>;
export declare const BehavioralQuestionRecordSchema: z.ZodObject<{
    questionId: z.ZodString;
    learningFactId: z.ZodString;
    promptGeneral: z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>;
    promptEnthusiast: z.ZodOptional<z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>>;
    options: z.ZodArray<z.ZodObject<{
        optionId: z.ZodString;
        label: z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>;
    }, z.core.$strict>>;
    traitMappingVersion: z.ZodString;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
}, z.core.$strict>;
export type BehavioralQuestionRecord = z.infer<typeof BehavioralQuestionRecordSchema>;
export declare const TopicSuggestionSchema: z.ZodObject<{
    topicKey: z.ZodString;
    label: z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>;
export type TopicSuggestion = z.infer<typeof TopicSuggestionSchema>;
/**
 * A reviewed, non-factual wrapper. Publication validation is responsible for
 * verifying that the text contains no animal claims and is approved.
 */
export declare const ChatWrapperRecordSchema: z.ZodObject<{
    wrapperId: z.ZodString;
    locale: z.ZodLiteral<"en">;
    text: z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>;
    allowedModes: z.ZodArray<z.ZodEnum<{
        CLOSEST: "CLOSEST";
        DIRECT: "DIRECT";
        SAFETY_REDIRECT: "SAFETY_REDIRECT";
        UNAVAILABLE: "UNAVAILABLE";
    }>>;
    curatorId: z.ZodString;
    reviewerId: z.ZodString;
    approvedAt: z.ZodISODateTime;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
}, z.core.$strict>;
export type ChatWrapperRecord = z.infer<typeof ChatWrapperRecordSchema>;
export declare const ChatWrapperBundleSchema: z.ZodObject<{
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    wrappers: z.ZodArray<z.ZodObject<{
        wrapperId: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>;
        allowedModes: z.ZodArray<z.ZodEnum<{
            CLOSEST: "CLOSEST";
            DIRECT: "DIRECT";
            SAFETY_REDIRECT: "SAFETY_REDIRECT";
            UNAVAILABLE: "UNAVAILABLE";
        }>>;
        curatorId: z.ZodString;
        reviewerId: z.ZodString;
        approvedAt: z.ZodISODateTime;
        status: z.ZodEnum<{
            APPROVED: "APPROVED";
            DRAFT: "DRAFT";
            IN_REVIEW: "IN_REVIEW";
            RETIRED: "RETIRED";
        }>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ChatWrapperBundle = z.infer<typeof ChatWrapperBundleSchema>;
export declare const ExhibitContentBundleSchema: z.ZodObject<{
    schemaVersion: z.ZodString;
    contentVersion: z.ZodString;
    exhibitId: z.ZodString;
    animalId: z.ZodString;
    opaqueExhibitCode: z.ZodString;
    locale: z.ZodLiteral<"en">;
    commonName: z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodLiteral<"en">;
        text: z.ZodString;
    }, z.core.$strict>;
    status: z.ZodEnum<{
        APPROVED: "APPROVED";
        DRAFT: "DRAFT";
        IN_REVIEW: "IN_REVIEW";
        RETIRED: "RETIRED";
    }>;
    effectiveAt: z.ZodISODateTime;
    retiredAt: z.ZodOptional<z.ZodISODateTime>;
    leadFactId: z.ZodString;
    facts: z.ZodArray<z.ZodObject<{
        factId: z.ZodString;
        topics: z.ZodArray<z.ZodString>;
        intents: z.ZodArray<z.ZodString>;
        variants: z.ZodObject<{
            general: z.ZodObject<{
                key: z.ZodString;
                locale: z.ZodLiteral<"en">;
                text: z.ZodString;
            }, z.core.$strict>;
            enthusiast: z.ZodOptional<z.ZodObject<{
                key: z.ZodString;
                locale: z.ZodLiteral<"en">;
                text: z.ZodString;
            }, z.core.$strict>>;
            firstPerson: z.ZodOptional<z.ZodObject<{
                key: z.ZodString;
                locale: z.ZodLiteral<"en">;
                text: z.ZodString;
            }, z.core.$strict>>;
        }, z.core.$strict>;
        embedding: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
        source: z.ZodObject<{
            title: z.ZodString;
            uri: z.ZodOptional<z.ZodURL>;
            publisher: z.ZodString;
            accessedAt: z.ZodISODateTime;
        }, z.core.$strict>;
        curatorId: z.ZodString;
        reviewerId: z.ZodString;
        approvedAt: z.ZodISODateTime;
        status: z.ZodEnum<{
            APPROVED: "APPROVED";
            DRAFT: "DRAFT";
            IN_REVIEW: "IN_REVIEW";
            RETIRED: "RETIRED";
        }>;
    }, z.core.$strict>>;
    behavioralQuestion: z.ZodObject<{
        questionId: z.ZodString;
        learningFactId: z.ZodString;
        promptGeneral: z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>;
        promptEnthusiast: z.ZodOptional<z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>>;
        options: z.ZodArray<z.ZodObject<{
            optionId: z.ZodString;
            label: z.ZodObject<{
                key: z.ZodString;
                locale: z.ZodLiteral<"en">;
                text: z.ZodString;
            }, z.core.$strict>;
        }, z.core.$strict>>;
        traitMappingVersion: z.ZodString;
        status: z.ZodEnum<{
            APPROVED: "APPROVED";
            DRAFT: "DRAFT";
            IN_REVIEW: "IN_REVIEW";
            RETIRED: "RETIRED";
        }>;
    }, z.core.$strict>;
    safeTopicSuggestions: z.ZodArray<z.ZodObject<{
        topicKey: z.ZodString;
        label: z.ZodObject<{
            key: z.ZodString;
            locale: z.ZodLiteral<"en">;
            text: z.ZodString;
        }, z.core.$strict>;
    }, z.core.$strict>>;
    sourceManifestHash: z.ZodString;
}, z.core.$strict>;
export type ExhibitContentBundle = z.infer<typeof ExhibitContentBundleSchema>;
export declare const CuratedChatFragmentSchema: z.ZodObject<{
    factId: z.ZodString;
    variant: z.ZodEnum<{
        enthusiast: "enthusiast";
        firstPerson: "firstPerson";
        general: "general";
    }>;
    locale: z.ZodLiteral<"en">;
    textKey: z.ZodString;
    exactText: z.ZodString;
}, z.core.$strict>;
export type CuratedChatFragment = z.infer<typeof CuratedChatFragmentSchema>;
/** Structured output only; clients never render free-form model prose. */
export declare const CuratedChatResponseSchema: z.ZodObject<{
    requestId: z.ZodString;
    exhibitId: z.ZodString;
    contentVersion: z.ZodString;
    locale: z.ZodLiteral<"en">;
    mode: z.ZodEnum<{
        CLOSEST: "CLOSEST";
        DIRECT: "DIRECT";
        SAFETY_REDIRECT: "SAFETY_REDIRECT";
        UNAVAILABLE: "UNAVAILABLE";
    }>;
    wrapperId: z.ZodString;
    fragments: z.ZodArray<z.ZodObject<{
        factId: z.ZodString;
        variant: z.ZodEnum<{
            enthusiast: "enthusiast";
            firstPerson: "firstPerson";
            general: "general";
        }>;
        locale: z.ZodLiteral<"en">;
        textKey: z.ZodString;
        exactText: z.ZodString;
    }, z.core.$strict>>;
    suggestedTopicKeys: z.ZodArray<z.ZodString>;
    expiresAt: z.ZodISODateTime;
}, z.core.$strict>;
export type CuratedChatResponse = z.infer<typeof CuratedChatResponseSchema>;
//# sourceMappingURL=companion-chat.d.ts.map