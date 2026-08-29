/**
 * SYNTHETIC FIXTURE CONTENT ONLY.
 *
 * These fictional animals, citations, approvals, and hashes are deterministic
 * test/development data. They must not be published as park-curated content.
 * Keeping them in this fixture-only module prevents placeholders from being
 * mistaken for production editorial records.
 */
export declare const SYNTHETIC_PILOT_FIXTURE_NOTICE: 'SYNTHETIC_TEST_CONTENT_ONLY';
export declare const SYNTHETIC_PILOT_SCHEMA_VERSION: '1.0.0';
export declare const SYNTHETIC_PILOT_CONTENT_VERSION: 'synthetic-pilot-2026-01';
export declare const SYNTHETIC_PILOT_LOCALE: 'en';
export declare const syntheticPilotSources: {
    riverGliderHabitat: {
        title: string;
        uri: string;
        publisher: string;
        accessedAt: string;
    };
    riverGliderCare: {
        title: string;
        uri: string;
        publisher: string;
        accessedAt: string;
    };
    canopyHopperHabitat: {
        title: string;
        uri: string;
        publisher: string;
        accessedAt: string;
    };
    canopyHopperCare: {
        title: string;
        uri: string;
        publisher: string;
        accessedAt: string;
    };
};
export declare const syntheticRiverGliderOptions: {
    optionId: string;
    label: {
        key: string;
        locale: "en";
        text: string;
    };
}[];
export declare const syntheticRiverGliderQuestion: {
    questionId: string;
    learningFactId: string;
    promptGeneral: {
        key: string;
        locale: "en";
        text: string;
    };
    promptEnthusiast: {
        key: string;
        locale: "en";
        text: string;
    };
    options: {
        optionId: string;
        label: {
            key: string;
            locale: "en";
            text: string;
        };
    }[];
    traitMappingVersion: string;
    status: "APPROVED";
};
export declare const syntheticCanopyHopperOptions: {
    optionId: string;
    label: {
        key: string;
        locale: "en";
        text: string;
    };
}[];
export declare const syntheticCanopyHopperQuestion: {
    questionId: string;
    learningFactId: string;
    promptGeneral: {
        key: string;
        locale: "en";
        text: string;
    };
    promptEnthusiast: {
        key: string;
        locale: "en";
        text: string;
    };
    options: {
        optionId: string;
        label: {
            key: string;
            locale: "en";
            text: string;
        };
    }[];
    traitMappingVersion: string;
    status: "APPROVED";
};
export declare const syntheticRiverGliderExhibit: {
    schemaVersion: "1.0.0";
    contentVersion: "synthetic-pilot-2026-01";
    exhibitId: string;
    animalId: string;
    opaqueExhibitCode: string;
    locale: "en";
    commonName: {
        key: string;
        locale: "en";
        text: string;
    };
    status: "APPROVED";
    effectiveAt: string;
    leadFactId: string;
    facts: ({
        factId: string;
        topics: string[];
        intents: string[];
        variants: {
            general: {
                key: string;
                locale: "en";
                text: string;
            };
            enthusiast: {
                key: string;
                locale: "en";
                text: string;
            };
            firstPerson: {
                key: string;
                locale: "en";
                text: string;
            };
        };
        source: {
            title: string;
            uri: string;
            publisher: string;
            accessedAt: string;
        };
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    } | {
        factId: string;
        topics: string[];
        intents: string[];
        variants: {
            firstPerson?: never;
            general: {
                key: string;
                locale: "en";
                text: string;
            };
            enthusiast: {
                key: string;
                locale: "en";
                text: string;
            };
        };
        source: {
            title: string;
            uri: string;
            publisher: string;
            accessedAt: string;
        };
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    })[];
    behavioralQuestion: {
        questionId: string;
        learningFactId: string;
        promptGeneral: {
            key: string;
            locale: "en";
            text: string;
        };
        promptEnthusiast: {
            key: string;
            locale: "en";
            text: string;
        };
        options: {
            optionId: string;
            label: {
                key: string;
                locale: "en";
                text: string;
            };
        }[];
        traitMappingVersion: string;
        status: "APPROVED";
    };
    safeTopicSuggestions: {
        topicKey: string;
        label: {
            key: string;
            locale: "en";
            text: string;
        };
    }[];
    sourceManifestHash: string;
};
export declare const syntheticCanopyHopperExhibit: {
    schemaVersion: "1.0.0";
    contentVersion: "synthetic-pilot-2026-01";
    exhibitId: string;
    animalId: string;
    opaqueExhibitCode: string;
    locale: "en";
    commonName: {
        key: string;
        locale: "en";
        text: string;
    };
    status: "APPROVED";
    effectiveAt: string;
    leadFactId: string;
    facts: ({
        factId: string;
        topics: string[];
        intents: string[];
        variants: {
            general: {
                key: string;
                locale: "en";
                text: string;
            };
            enthusiast: {
                key: string;
                locale: "en";
                text: string;
            };
            firstPerson: {
                key: string;
                locale: "en";
                text: string;
            };
        };
        source: {
            title: string;
            uri: string;
            publisher: string;
            accessedAt: string;
        };
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    } | {
        factId: string;
        topics: string[];
        intents: string[];
        variants: {
            firstPerson?: never;
            general: {
                key: string;
                locale: "en";
                text: string;
            };
            enthusiast: {
                key: string;
                locale: "en";
                text: string;
            };
        };
        source: {
            title: string;
            uri: string;
            publisher: string;
            accessedAt: string;
        };
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    })[];
    behavioralQuestion: {
        questionId: string;
        learningFactId: string;
        promptGeneral: {
            key: string;
            locale: "en";
            text: string;
        };
        promptEnthusiast: {
            key: string;
            locale: "en";
            text: string;
        };
        options: {
            optionId: string;
            label: {
                key: string;
                locale: "en";
                text: string;
            };
        }[];
        traitMappingVersion: string;
        status: "APPROVED";
    };
    safeTopicSuggestions: {
        topicKey: string;
        label: {
            key: string;
            locale: "en";
            text: string;
        };
    }[];
    sourceManifestHash: string;
};
export declare const syntheticPilotExhibits: {
    schemaVersion: "1.0.0";
    contentVersion: "synthetic-pilot-2026-01";
    exhibitId: string;
    animalId: string;
    opaqueExhibitCode: string;
    locale: "en";
    commonName: {
        key: string;
        locale: "en";
        text: string;
    };
    status: "APPROVED";
    effectiveAt: string;
    leadFactId: string;
    facts: ({
        factId: string;
        topics: string[];
        intents: string[];
        variants: {
            general: {
                key: string;
                locale: "en";
                text: string;
            };
            enthusiast: {
                key: string;
                locale: "en";
                text: string;
            };
            firstPerson: {
                key: string;
                locale: "en";
                text: string;
            };
        };
        source: {
            title: string;
            uri: string;
            publisher: string;
            accessedAt: string;
        };
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    } | {
        factId: string;
        topics: string[];
        intents: string[];
        variants: {
            firstPerson?: never;
            general: {
                key: string;
                locale: "en";
                text: string;
            };
            enthusiast: {
                key: string;
                locale: "en";
                text: string;
            };
        };
        source: {
            title: string;
            uri: string;
            publisher: string;
            accessedAt: string;
        };
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    })[];
    behavioralQuestion: {
        questionId: string;
        learningFactId: string;
        promptGeneral: {
            key: string;
            locale: "en";
            text: string;
        };
        promptEnthusiast: {
            key: string;
            locale: "en";
            text: string;
        };
        options: {
            optionId: string;
            label: {
                key: string;
                locale: "en";
                text: string;
            };
        }[];
        traitMappingVersion: string;
        status: "APPROVED";
    };
    safeTopicSuggestions: {
        topicKey: string;
        label: {
            key: string;
            locale: "en";
            text: string;
        };
    }[];
    sourceManifestHash: string;
}[];
export declare const syntheticPilotWrapperBundle: {
    schemaVersion: "1.0.0";
    contentVersion: "synthetic-pilot-2026-01";
    locale: "en";
    wrappers: ({
        wrapperId: string;
        locale: "en";
        text: {
            key: string;
            locale: "en";
            text: string;
        };
        allowedModes: "DIRECT"[];
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    } | {
        wrapperId: string;
        locale: "en";
        text: {
            key: string;
            locale: "en";
            text: string;
        };
        allowedModes: "CLOSEST"[];
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    } | {
        wrapperId: string;
        locale: "en";
        text: {
            key: string;
            locale: "en";
            text: string;
        };
        allowedModes: "UNAVAILABLE"[];
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    } | {
        wrapperId: string;
        locale: "en";
        text: {
            key: string;
            locale: "en";
            text: string;
        };
        allowedModes: "SAFETY_REDIRECT"[];
        curatorId: string;
        reviewerId: string;
        approvedAt: string;
        status: "APPROVED";
    })[];
};
export interface SyntheticPilotManifestEntryFixture {
    exhibitId: string;
    animalId: string;
    opaqueExhibitCode: string;
    bundleKey: string;
    bundleIntegritySha256: string;
    status: 'APPROVED';
    effectiveAt: string;
}
export interface SyntheticPilotManifestFixture {
    fixtureNotice: typeof SYNTHETIC_PILOT_FIXTURE_NOTICE;
    schemaVersion: typeof SYNTHETIC_PILOT_SCHEMA_VERSION;
    contentVersion: typeof SYNTHETIC_PILOT_CONTENT_VERSION;
    locale: typeof SYNTHETIC_PILOT_LOCALE;
    publishedAt: string;
    wrapperBundleKey: string;
    wrapperBundleIntegritySha256: string;
    exhibits: SyntheticPilotManifestEntryFixture[];
}
/** Synthetic stand-in for the active English pilot manifest. */
export declare const syntheticPilotManifest: {
    fixtureNotice: "SYNTHETIC_TEST_CONTENT_ONLY";
    schemaVersion: "1.0.0";
    contentVersion: "synthetic-pilot-2026-01";
    locale: "en";
    publishedAt: string;
    wrapperBundleKey: string;
    wrapperBundleIntegritySha256: string;
    exhibits: {
        exhibitId: string;
        animalId: string;
        opaqueExhibitCode: string;
        bundleKey: string;
        bundleIntegritySha256: string;
        status: "APPROVED";
        effectiveAt: string;
    }[];
};
//# sourceMappingURL=companion-chat-pilot.d.ts.map