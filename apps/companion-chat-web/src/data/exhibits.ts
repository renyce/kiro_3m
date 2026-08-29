import {
  ExhibitContentBundleSchema,
  SYNTHETIC_PILOT_CONTENT_VERSION,
  SYNTHETIC_PILOT_SCHEMA_VERSION,
  syntheticPilotExhibits,
  type ExhibitContentBundle,
  type LocalizedText,
} from '@wildlife-whisper/contracts/browser';

export interface ExhibitPresentation {
  readonly emoji: string;
  readonly habitat: string;
  readonly accent: string;
  readonly shortDescription: string;
}

interface DemoExhibitDefinition extends ExhibitPresentation {
  readonly slug: string;
  readonly commonName: string;
  readonly opaqueCode: string;
  readonly fact: string;
  readonly question: string;
  readonly options: readonly [
    { readonly slug: string; readonly label: string },
    { readonly slug: string; readonly label: string },
  ];
  readonly hashCharacter: string;
}

const CONTENT_VERSION = SYNTHETIC_PILOT_CONTENT_VERSION;
const MODEL_VERSION = 'synthetic-traits-2026-01';
const EFFECTIVE_AT = '2026-01-15T10:00:00Z';
const APPROVED_AT = '2026-01-12T09:00:00Z';

function english(key: string, text: string): LocalizedText {
  return { key, locale: 'en', text };
}

const additionalDefinitions: readonly DemoExhibitDefinition[] = [
  {
    slug: 'meadow-sentinel',
    commonName: 'Golden Meadow Sentinel',
    opaqueCode: 'ms_D4k8P2vQ7x',
    emoji: '🦫',
    habitat: 'Sunlit grassland',
    accent: '#d59a28',
    shortDescription: 'A watchful neighbor that keeps the meadow connected.',
    fact: 'Golden meadow sentinels take turns watching from warm stones while their family groups gather food nearby.',
    question: 'When you have time to recharge, what sounds better?',
    options: [
      { slug: 'gather', label: 'Spend time with a welcoming group' },
      { slug: 'quiet', label: 'Find a peaceful place of my own' },
    ],
    hashCharacter: '3',
  },
  {
    slug: 'ember-fox',
    commonName: 'Dusktail Ember Fox',
    opaqueCode: 'ef_K9s3W6mR1c',
    emoji: '🦊',
    habitat: 'Twilight woodland',
    accent: '#c85d35',
    shortDescription: 'A curious twilight traveler with a bright, independent spark.',
    fact: 'Dusktail ember foxes follow winding scent trails after sunset and rest in sheltered woodland hollows by day.',
    question: 'When does your best creative energy usually appear?',
    options: [
      { slug: 'evening', label: 'Later, when the world gets quieter' },
      { slug: 'morning', label: 'Early, when the day feels fresh' },
    ],
    hashCharacter: '4',
  },
  {
    slug: 'moonlit-owl',
    commonName: 'Moonlit Listening Owl',
    opaqueCode: 'mo_T2n7H5qL8b',
    emoji: '🦉',
    habitat: 'Old-growth forest',
    accent: '#665f9e',
    shortDescription: 'A patient observer that notices what others may miss.',
    fact: 'Moonlit listening owls remain still beneath dense branches, using tiny sounds to understand the forest around them.',
    question: 'When a decision matters, what is your first instinct?',
    options: [
      { slug: 'observe', label: 'Watch, listen, and think it through' },
      { slug: 'respond', label: 'Choose a direction and adjust as I go' },
    ],
    hashCharacter: '5',
  },
  {
    slug: 'tidepool-otter',
    commonName: 'Pebblecrest Tidepool Otter',
    opaqueCode: 'to_B6r1Y8pC4z',
    emoji: '🦦',
    habitat: 'Rocky shoreline',
    accent: '#238a9b',
    shortDescription: 'A playful problem-solver that turns discovery into a shared event.',
    fact: 'Pebblecrest tidepool otters search rocky pools together and pass interesting shells between group members.',
    question: 'You discover something exciting. What do you do?',
    options: [
      { slug: 'together', label: 'Share it and explore it together' },
      { slug: 'solo', label: 'Study it on my own for a while' },
    ],
    hashCharacter: '6',
  },
  {
    slug: 'stoneback-tortoise',
    commonName: 'Mossy Stoneback Tortoise',
    opaqueCode: 'st_F3v9N2dM7k',
    emoji: '🐢',
    habitat: 'Mossy highland',
    accent: '#718342',
    shortDescription: 'A steady pathfinder that carries calm wherever it goes.',
    fact: 'Mossy stoneback tortoises use the same sheltered highland paths for years, changing routes slowly as seasons shift.',
    question: 'When your usual plan changes, what feels most natural?',
    options: [
      { slug: 'familiar', label: 'Find a familiar pattern I can trust' },
      { slug: 'new', label: 'Use the change to try something new' },
    ],
    hashCharacter: '7',
  },
  {
    slug: 'skytrail-falcon',
    commonName: 'Bluewing Skytrail Falcon',
    opaqueCode: 'sf_J8c2A5wP9h',
    emoji: '🦅',
    habitat: 'Open mountain sky',
    accent: '#3979a6',
    shortDescription: 'A bold horizon-seeker with a clear view of what comes next.',
    fact: 'Bluewing skytrail falcons ride rising mountain air and investigate unfamiliar valleys from high above.',
    question: 'Which kind of route would you rather take?',
    options: [
      { slug: 'unknown', label: 'The route leading somewhere I have not seen' },
      { slug: 'known', label: 'The route with landmarks I already know' },
    ],
    hashCharacter: '8',
  },
  {
    slug: 'grove-deer',
    commonName: 'Fernwood Grove Deer',
    opaqueCode: 'gd_R5m1E7tK3q',
    emoji: '🦌',
    habitat: 'Fern-filled grove',
    accent: '#4d8b68',
    shortDescription: 'A gentle community member tuned in to the needs of the grove.',
    fact: 'Fernwood grove deer travel in small groups and guide one another toward seasonal feeding clearings.',
    question: 'A group has one useful resource left. What do you prefer?',
    options: [
      { slug: 'share', label: 'Find a fair way for everyone to share it' },
      { slug: 'reserve', label: 'Save it carefully until it is truly needed' },
    ],
    hashCharacter: '9',
  },
  {
    slug: 'rainforest-gecko',
    commonName: 'Prism Rainforest Gecko',
    opaqueCode: 'rg_P7x4U2nV6a',
    emoji: '🦎',
    habitat: 'Rainforest canopy',
    accent: '#2f9a71',
    shortDescription: 'An adaptable explorer that finds possibility on every surface.',
    fact: 'Prism rainforest geckos move between bark, broad leaves, and smooth stems as changing rain reveals new routes.',
    question: 'How do you like to build a new skill?',
    options: [
      { slug: 'switch', label: 'Try several approaches and switch between them' },
      { slug: 'master', label: 'Choose one approach and practice it deeply' },
    ],
    hashCharacter: 'a',
  },
];

function makeExhibit(definition: DemoExhibitDefinition): ExhibitContentBundle {
  const exhibitId = `exhibit.synthetic.${definition.slug}.v1`;
  const animalId = `animal.synthetic.${definition.slug}.v1`;
  const factId = `fact.synthetic.${definition.slug}.habitat.v1`;
  const questionId = `question.synthetic.${definition.slug}.${
    definition.slug === 'meadow-sentinel' ? 'together' :
    definition.slug === 'ember-fox' ? 'energy' :
    definition.slug === 'moonlit-owl' ? 'decide' :
    definition.slug === 'tidepool-otter' ? 'share' :
    definition.slug === 'stoneback-tortoise' ? 'change' :
    definition.slug === 'skytrail-falcon' ? 'horizon' :
    definition.slug === 'grove-deer' ? 'resources' : 'variety'
  }.v1`;
  return ExhibitContentBundleSchema.parse({
    schemaVersion: SYNTHETIC_PILOT_SCHEMA_VERSION,
    contentVersion: CONTENT_VERSION,
    exhibitId,
    animalId,
    opaqueExhibitCode: definition.opaqueCode,
    locale: 'en',
    commonName: english(`exhibit.synthetic.${definition.slug}.commonName`, definition.commonName),
    status: 'APPROVED',
    effectiveAt: EFFECTIVE_AT,
    leadFactId: factId,
    facts: [{
      factId,
      topics: ['habitat', 'behavior'],
      intents: ['where-it-lives', 'what-it-does'],
      variants: {
        general: english(`fact.synthetic.${definition.slug}.habitat.general`, definition.fact),
        firstPerson: english(`fact.synthetic.${definition.slug}.habitat.firstPerson`, definition.fact),
      },
      source: {
        title: `Synthetic ${definition.commonName} habitat notes`,
        uri: `https://fixtures.invalid/wildlife-whisper/${definition.slug}`,
        publisher: 'Synthetic Website Prototype Fixture',
        accessedAt: '2026-01-10T09:00:00Z',
      },
      curatorId: 'synthetic-curator-web-01',
      reviewerId: 'synthetic-reviewer-web-01',
      approvedAt: APPROVED_AT,
      status: 'APPROVED',
    }],
    behavioralQuestion: {
      questionId,
      learningFactId: factId,
      promptGeneral: english(`question.synthetic.${definition.slug}.general`, definition.question),
      options: definition.options.map((option) => ({
        optionId: `option.synthetic.${definition.slug}.${option.slug}.v1`,
        label: english(`question.synthetic.${definition.slug}.option.${option.slug}`, option.label),
      })),
      traitMappingVersion: MODEL_VERSION,
      status: 'APPROVED',
    },
    safeTopicSuggestions: [{
      topicKey: `topic.synthetic.${definition.slug}.habitat`,
      label: english(`topic.synthetic.${definition.slug}.habitat.label`, 'Its habitat and daily routine'),
    }],
    sourceManifestHash: `sha256:${definition.hashCharacter.repeat(64)}`,
  });
}

const generatedExhibits = additionalDefinitions.map(makeExhibit);

export const EXHIBITS = Object.freeze([
  ...syntheticPilotExhibits,
  ...generatedExhibits,
] satisfies ExhibitContentBundle[]);

const presentations = new Map<string, ExhibitPresentation>([
  ['exhibit.synthetic.river-glider.v1', {
    emoji: '🦦',
    habitat: 'Reed-lined river',
    accent: '#2c8791',
    shortDescription: 'A calm dusk traveler at home among reeds and shallow water.',
  }],
  ['exhibit.synthetic.canopy-hopper.v1', {
    emoji: '🐒',
    habitat: 'Sunlit canopy',
    accent: '#d17d2f',
    shortDescription: 'An energetic branch-to-branch explorer that likes having choices.',
  }],
  ...additionalDefinitions.map((definition) => [
    `exhibit.synthetic.${definition.slug}.v1`,
    {
      emoji: definition.emoji,
      habitat: definition.habitat,
      accent: definition.accent,
      shortDescription: definition.shortDescription,
    },
  ] as const),
]);

export function presentationFor(exhibitId: string): ExhibitPresentation {
  return presentations.get(exhibitId) ?? {
    emoji: '🐾',
    habitat: 'Wildlife habitat',
    accent: '#39705d',
    shortDescription: 'A fictional wildlife encounter.',
  };
}

export function exhibitByCode(code: string): ExhibitContentBundle | undefined {
  return EXHIBITS.find((exhibit) => exhibit.opaqueExhibitCode === code);
}
