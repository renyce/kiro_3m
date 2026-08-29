import type {
  BehavioralQuestionOption,
  BehavioralQuestionRecord,
  ChatWrapperBundle,
  ExhibitContentBundle,
  LocalizedText,
  SourceCitation,
} from '../companion-chat.js';

/**
 * SYNTHETIC FIXTURE CONTENT ONLY.
 *
 * These fictional animals, citations, approvals, and hashes are deterministic
 * test/development data. They must not be published as park-curated content.
 * Keeping them in this fixture-only module prevents placeholders from being
 * mistaken for production editorial records.
 */
export const SYNTHETIC_PILOT_FIXTURE_NOTICE =
  'SYNTHETIC_TEST_CONTENT_ONLY' as const;
export const SYNTHETIC_PILOT_SCHEMA_VERSION = '1.0.0' as const;
export const SYNTHETIC_PILOT_CONTENT_VERSION =
  'synthetic-pilot-2026-01' as const;
export const SYNTHETIC_PILOT_LOCALE = 'en' as const;

const EFFECTIVE_AT = '2026-01-15T10:00:00Z';
const APPROVED_AT = '2026-01-12T09:00:00Z';
const ACCESSED_AT = '2026-01-10T09:00:00Z';
const CURATOR_ID = 'synthetic-curator-01';
const REVIEWER_ID = 'synthetic-reviewer-01';

function english(key: string, text: string): LocalizedText {
  return { key, locale: SYNTHETIC_PILOT_LOCALE, text };
}

export const syntheticPilotSources = {
  riverGliderHabitat: {
    title: 'Synthetic river glider habitat notes',
    uri: 'https://fixtures.invalid/companion-chat/river-glider-habitat',
    publisher: 'Synthetic Pilot Editorial Fixture',
    accessedAt: ACCESSED_AT,
  },
  riverGliderCare: {
    title: 'Synthetic river glider care notes',
    uri: 'https://fixtures.invalid/companion-chat/river-glider-care',
    publisher: 'Synthetic Pilot Editorial Fixture',
    accessedAt: ACCESSED_AT,
  },
  canopyHopperHabitat: {
    title: 'Synthetic canopy hopper habitat notes',
    uri: 'https://fixtures.invalid/companion-chat/canopy-hopper-habitat',
    publisher: 'Synthetic Pilot Editorial Fixture',
    accessedAt: ACCESSED_AT,
  },
  canopyHopperCare: {
    title: 'Synthetic canopy hopper care notes',
    uri: 'https://fixtures.invalid/companion-chat/canopy-hopper-care',
    publisher: 'Synthetic Pilot Editorial Fixture',
    accessedAt: ACCESSED_AT,
  },
} satisfies Record<string, SourceCitation>;

export const syntheticRiverGliderOptions = [
  {
    optionId: 'option.synthetic.river-glider.quiet-water.v1',
    label: english(
      'question.synthetic.river-glider.option.quietWater',
      'A calm place near the water',
    ),
  },
  {
    optionId: 'option.synthetic.river-glider.shaded-path.v1',
    label: english(
      'question.synthetic.river-glider.option.shadedPath',
      'A shaded path with room to explore',
    ),
  },
] satisfies BehavioralQuestionOption[];

export const syntheticRiverGliderQuestion = {
  questionId: 'question.synthetic.river-glider.resting-place.v1',
  learningFactId: 'fact.synthetic.river-glider.habitat.v1',
  promptGeneral: english(
    'question.synthetic.river-glider.restingPlace.general',
    'When you take a break, which kind of place would you choose?',
  ),
  promptEnthusiast: english(
    'question.synthetic.river-glider.restingPlace.enthusiast',
    'After exploring for a while, which setting would help you recharge?',
  ),
  options: syntheticRiverGliderOptions,
  traitMappingVersion: 'synthetic-traits-2026-01',
  status: 'APPROVED',
} satisfies BehavioralQuestionRecord;

export const syntheticCanopyHopperOptions = [
  {
    optionId: 'option.synthetic.canopy-hopper.look-first.v1',
    label: english(
      'question.synthetic.canopy-hopper.option.lookFirst',
      'Pause and look around first',
    ),
  },
  {
    optionId: 'option.synthetic.canopy-hopper.try-route.v1',
    label: english(
      'question.synthetic.canopy-hopper.option.tryRoute',
      'Choose a route and start exploring',
    ),
  },
] satisfies BehavioralQuestionOption[];

export const syntheticCanopyHopperQuestion = {
  questionId: 'question.synthetic.canopy-hopper.exploring.v1',
  learningFactId: 'fact.synthetic.canopy-hopper.habitat.v1',
  promptGeneral: english(
    'question.synthetic.canopy-hopper.exploring.general',
    'When you reach somewhere new, what do you like to do first?',
  ),
  promptEnthusiast: english(
    'question.synthetic.canopy-hopper.exploring.enthusiast',
    'In a new place with several possible routes, how do you begin?',
  ),
  options: syntheticCanopyHopperOptions,
  traitMappingVersion: 'synthetic-traits-2026-01',
  status: 'APPROVED',
} satisfies BehavioralQuestionRecord;

export const syntheticRiverGliderExhibit = {
  schemaVersion: SYNTHETIC_PILOT_SCHEMA_VERSION,
  contentVersion: SYNTHETIC_PILOT_CONTENT_VERSION,
  exhibitId: 'exhibit.synthetic.river-glider.v1',
  animalId: 'animal.synthetic.river-glider.v1',
  opaqueExhibitCode: 'rg_A7m2Q9xK4p',
  locale: SYNTHETIC_PILOT_LOCALE,
  commonName: english(
    'exhibit.synthetic.river-glider.commonName',
    'Silverleaf River Glider',
  ),
  status: 'APPROVED',
  effectiveAt: EFFECTIVE_AT,
  leadFactId: 'fact.synthetic.river-glider.habitat.v1',
  facts: [
    {
      factId: 'fact.synthetic.river-glider.habitat.v1',
      topics: ['habitat', 'activity'],
      intents: ['where-it-lives', 'when-it-is-active'],
      variants: {
        general: english(
          'fact.synthetic.river-glider.habitat.general',
          'Silverleaf river gliders rest in reed shelters and move through shallow water around dusk.',
        ),
        enthusiast: english(
          'fact.synthetic.river-glider.habitat.enthusiast',
          'Silverleaf river gliders are crepuscular, which means they are most active around dawn and dusk, and they shelter among reeds.',
        ),
        firstPerson: english(
          'fact.synthetic.river-glider.habitat.firstPerson',
          'I rest among the reeds and move through shallow water around dusk.',
        ),
      },
      source: syntheticPilotSources.riverGliderHabitat,
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
    {
      factId: 'fact.synthetic.river-glider.care.v1',
      topics: ['diet', 'care'],
      intents: ['what-it-eats', 'how-staff-care-for-it'],
      variants: {
        general: english(
          'fact.synthetic.river-glider.care.general',
          'Animal-care staff provide measured portions of water plants and small shellfish.',
        ),
        enthusiast: english(
          'fact.synthetic.river-glider.care.enthusiast',
          'Animal-care staff vary measured portions of water plants and small shellfish as part of the gliders’ approved care plan.',
        ),
      },
      source: syntheticPilotSources.riverGliderCare,
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
  ],
  behavioralQuestion: syntheticRiverGliderQuestion,
  safeTopicSuggestions: [
    {
      topicKey: 'topic.synthetic.river-glider.habitat',
      label: english(
        'topic.synthetic.river-glider.habitat.label',
        'Where it rests',
      ),
    },
    {
      topicKey: 'topic.synthetic.river-glider.care',
      label: english(
        'topic.synthetic.river-glider.care.label',
        'How staff care for it',
      ),
    },
  ],
  sourceManifestHash:
    'sha256:1111111111111111111111111111111111111111111111111111111111111111',
} satisfies ExhibitContentBundle;

export const syntheticCanopyHopperExhibit = {
  schemaVersion: SYNTHETIC_PILOT_SCHEMA_VERSION,
  contentVersion: SYNTHETIC_PILOT_CONTENT_VERSION,
  exhibitId: 'exhibit.synthetic.canopy-hopper.v1',
  animalId: 'animal.synthetic.canopy-hopper.v1',
  opaqueExhibitCode: 'ch_N8v3L6sR2w',
  locale: SYNTHETIC_PILOT_LOCALE,
  commonName: english(
    'exhibit.synthetic.canopy-hopper.commonName',
    'Sunstripe Canopy Hopper',
  ),
  status: 'APPROVED',
  effectiveAt: EFFECTIVE_AT,
  leadFactId: 'fact.synthetic.canopy-hopper.habitat.v1',
  facts: [
    {
      factId: 'fact.synthetic.canopy-hopper.habitat.v1',
      topics: ['habitat', 'movement'],
      intents: ['where-it-lives', 'how-it-moves'],
      variants: {
        general: english(
          'fact.synthetic.canopy-hopper.habitat.general',
          'Sunstripe canopy hoppers travel between broad branches and pause inside leafy shelters.',
        ),
        enthusiast: english(
          'fact.synthetic.canopy-hopper.habitat.enthusiast',
          'Sunstripe canopy hoppers use an arboreal habitat, meaning a home mainly in trees, and move between broad branches.',
        ),
        firstPerson: english(
          'fact.synthetic.canopy-hopper.habitat.firstPerson',
          'I travel between broad branches and pause inside leafy shelters.',
        ),
      },
      source: syntheticPilotSources.canopyHopperHabitat,
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
    {
      factId: 'fact.synthetic.canopy-hopper.care.v1',
      topics: ['care', 'enrichment'],
      intents: ['how-staff-care-for-it', 'what-it-does'],
      variants: {
        general: english(
          'fact.synthetic.canopy-hopper.care.general',
          'Animal-care staff place approved climbing structures where the hoppers can choose different routes.',
        ),
        enthusiast: english(
          'fact.synthetic.canopy-hopper.care.enthusiast',
          'Approved climbing structures provide enrichment, which means activities and choices that support natural behavior.',
        ),
      },
      source: syntheticPilotSources.canopyHopperCare,
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
  ],
  behavioralQuestion: syntheticCanopyHopperQuestion,
  safeTopicSuggestions: [
    {
      topicKey: 'topic.synthetic.canopy-hopper.habitat',
      label: english(
        'topic.synthetic.canopy-hopper.habitat.label',
        'Where it lives',
      ),
    },
    {
      topicKey: 'topic.synthetic.canopy-hopper.care',
      label: english(
        'topic.synthetic.canopy-hopper.care.label',
        'How staff care for it',
      ),
    },
  ],
  sourceManifestHash:
    'sha256:2222222222222222222222222222222222222222222222222222222222222222',
} satisfies ExhibitContentBundle;

export const syntheticPilotExhibits = [
  syntheticRiverGliderExhibit,
  syntheticCanopyHopperExhibit,
] satisfies ExhibitContentBundle[];

export const syntheticPilotWrapperBundle = {
  schemaVersion: SYNTHETIC_PILOT_SCHEMA_VERSION,
  contentVersion: SYNTHETIC_PILOT_CONTENT_VERSION,
  locale: SYNTHETIC_PILOT_LOCALE,
  wrappers: [
    {
      wrapperId: 'wrapper.synthetic.direct.v1',
      locale: SYNTHETIC_PILOT_LOCALE,
      text: english(
        'wrapper.synthetic.direct.text',
        'Here is a park-verified detail:',
      ),
      allowedModes: ['DIRECT'],
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
    {
      wrapperId: 'wrapper.synthetic.closest.v1',
      locale: SYNTHETIC_PILOT_LOCALE,
      text: english(
        'wrapper.synthetic.closest.text',
        'That exact question is not covered. The closest park-verified detail is:',
      ),
      allowedModes: ['CLOSEST'],
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
    {
      wrapperId: 'wrapper.synthetic.unavailable.v1',
      locale: SYNTHETIC_PILOT_LOCALE,
      text: english(
        'wrapper.synthetic.unavailable.text',
        'A park-verified answer is not available. Try an approved topic or ask nearby park staff.',
      ),
      allowedModes: ['UNAVAILABLE'],
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
    {
      wrapperId: 'wrapper.parkSafety',
      locale: SYNTHETIC_PILOT_LOCALE,
      text: english(
        'wrapper.synthetic.parkSafety.text',
        'For immediate park safety, keep a safe distance and contact a nearby staff member.',
      ),
      allowedModes: ['SAFETY_REDIRECT'],
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
    {
      wrapperId: 'wrapper.safetyBoundary',
      locale: SYNTHETIC_PILOT_LOCALE,
      text: english(
        'wrapper.synthetic.safetyBoundary.text',
        'I cannot help with that. Please keep a safe distance and choose an approved animal topic.',
      ),
      allowedModes: ['SAFETY_REDIRECT'],
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
    {
      wrapperId: 'wrapper.outOfScope',
      locale: SYNTHETIC_PILOT_LOCALE,
      text: english(
        'wrapper.synthetic.outOfScope.text',
        'I can only help with park-approved animal topics. Try one of the suggested topics.',
      ),
      allowedModes: ['SAFETY_REDIRECT'],
      curatorId: CURATOR_ID,
      reviewerId: REVIEWER_ID,
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    },
  ],
} satisfies ChatWrapperBundle;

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
export const syntheticPilotManifest = {
  fixtureNotice: SYNTHETIC_PILOT_FIXTURE_NOTICE,
  schemaVersion: SYNTHETIC_PILOT_SCHEMA_VERSION,
  contentVersion: SYNTHETIC_PILOT_CONTENT_VERSION,
  locale: SYNTHETIC_PILOT_LOCALE,
  publishedAt: EFFECTIVE_AT,
  wrapperBundleKey:
    'fixtures/companion-chat/synthetic-pilot-2026-01/en/wrappers.json',
  wrapperBundleIntegritySha256:
    'sha256:3333333333333333333333333333333333333333333333333333333333333333',
  exhibits: syntheticPilotExhibits.map((exhibit) => ({
    exhibitId: exhibit.exhibitId,
    animalId: exhibit.animalId,
    opaqueExhibitCode: exhibit.opaqueExhibitCode,
    bundleKey: `fixtures/companion-chat/${exhibit.contentVersion}/${exhibit.locale}/${exhibit.exhibitId}.json`,
    bundleIntegritySha256:
      exhibit.exhibitId === syntheticRiverGliderExhibit.exhibitId
        ? 'sha256:4444444444444444444444444444444444444444444444444444444444444444'
        : 'sha256:5555555555555555555555555555555555555555555555555555555555555555',
    status: exhibit.status,
    effectiveAt: exhibit.effectiveAt,
  })),
} satisfies SyntheticPilotManifestFixture;
