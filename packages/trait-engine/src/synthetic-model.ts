import type {
  AnimalTraitVector,
  QuestionOptionMapping,
  TraitKey,
  TraitModelBundle,
} from './index.js';

const TRAIT_KEYS = Object.freeze([
  'social_orientation',
  'activity_window',
  'risk_style',
  'decision_pace',
  'resource_strategy',
  'novelty_style',
] as const satisfies readonly TraitKey[]);

export const SYNTHETIC_TRAIT_MODEL_VERSION = 'synthetic-traits-2026-01';
export const SYNTHETIC_FORMULA_VERSION = 'prototype-formula-1';

interface SyntheticAnimalDefinition {
  readonly slug: string;
  readonly animalId: string;
  readonly exhibitId: string;
  readonly factId: string;
  readonly values: Readonly<Record<TraitKey, number>>;
  readonly lines: {
    readonly connection: string;
    readonly rhythm: string;
    readonly exploration: string;
  };
}

const animals: readonly SyntheticAnimalDefinition[] = [
  {
    slug: 'river-glider',
    animalId: 'animal.synthetic.river-glider.v1',
    exhibitId: 'exhibit.synthetic.river-glider.v1',
    factId: 'fact.synthetic.river-glider.habitat.v1',
    values: { social_orientation: -0.2, activity_window: 0.4, risk_style: -0.5, decision_pace: -0.7, resource_strategy: 0.2, novelty_style: -0.1 },
    lines: {
      connection: 'You make room for quiet connection without needing to be at the center of everything.',
      rhythm: 'Like a river glider at dusk, you seem comfortable finding your own steady rhythm.',
      exploration: 'You tend to explore thoughtfully, noticing a safe path before moving ahead.',
    },
  },
  {
    slug: 'canopy-hopper',
    animalId: 'animal.synthetic.canopy-hopper.v1',
    exhibitId: 'exhibit.synthetic.canopy-hopper.v1',
    factId: 'fact.synthetic.canopy-hopper.habitat.v1',
    values: { social_orientation: 0.2, activity_window: -0.2, risk_style: 0.5, decision_pace: 0.6, resource_strategy: 0.1, novelty_style: 0.8 },
    lines: {
      connection: 'You balance independence with an openness to the activity around you.',
      rhythm: 'Like a canopy hopper choosing its next branch, you are ready to move when possibility appears.',
      exploration: 'New routes catch your attention, and you learn by trying what is ahead.',
    },
  },
  {
    slug: 'meadow-sentinel',
    animalId: 'animal.synthetic.meadow-sentinel.v1',
    exhibitId: 'exhibit.synthetic.meadow-sentinel.v1',
    factId: 'fact.synthetic.meadow-sentinel.habitat.v1',
    values: { social_orientation: 0.8, activity_window: -0.4, risk_style: -0.3, decision_pace: -0.2, resource_strategy: 0.5, novelty_style: -0.2 },
    lines: {
      connection: 'You notice how a group is doing and help create space where others can feel included.',
      rhythm: 'Like a meadow sentinel, you pause long enough to understand what is happening around you.',
      exploration: 'You meet change with awareness, checking the landscape before choosing a direction.',
    },
  },
  {
    slug: 'ember-fox',
    animalId: 'animal.synthetic.ember-fox.v1',
    exhibitId: 'exhibit.synthetic.ember-fox.v1',
    factId: 'fact.synthetic.ember-fox.habitat.v1',
    values: { social_orientation: -0.5, activity_window: 0.9, risk_style: 0.3, decision_pace: 0.4, resource_strategy: -0.2, novelty_style: 0.7 },
    lines: {
      connection: 'You are comfortable carrying your own spark while still staying aware of others.',
      rhythm: 'Your energy comes alive when the world grows quieter and there is room to focus.',
      exploration: 'Like an ember fox following a new scent, curiosity often draws you beyond the familiar.',
    },
  },
  {
    slug: 'moonlit-owl',
    animalId: 'animal.synthetic.moonlit-owl.v1',
    exhibitId: 'exhibit.synthetic.moonlit-owl.v1',
    factId: 'fact.synthetic.moonlit-owl.habitat.v1',
    values: { social_orientation: -0.7, activity_window: 1, risk_style: -0.4, decision_pace: -0.9, resource_strategy: 0.1, novelty_style: 0.2 },
    lines: {
      connection: 'You value quiet understanding and do not need constant activity to feel connected.',
      rhythm: 'Like a moonlit owl, you give yourself time to observe before making your move.',
      exploration: 'You approach the unknown with patience, letting details come into focus first.',
    },
  },
  {
    slug: 'tidepool-otter',
    animalId: 'animal.synthetic.tidepool-otter.v1',
    exhibitId: 'exhibit.synthetic.tidepool-otter.v1',
    factId: 'fact.synthetic.tidepool-otter.habitat.v1',
    values: { social_orientation: 0.9, activity_window: -0.1, risk_style: 0.4, decision_pace: 0.5, resource_strategy: 0.8, novelty_style: 0.6 },
    lines: {
      connection: 'Shared discoveries feel meaningful to you, especially when everyone gets to take part.',
      rhythm: 'Like a tidepool otter, you bring playful momentum to the moments you care about.',
      exploration: 'You are willing to test a new idea and invite others into the adventure.',
    },
  },
  {
    slug: 'stoneback-tortoise',
    animalId: 'animal.synthetic.stoneback-tortoise.v1',
    exhibitId: 'exhibit.synthetic.stoneback-tortoise.v1',
    factId: 'fact.synthetic.stoneback-tortoise.habitat.v1',
    values: { social_orientation: -0.3, activity_window: -0.6, risk_style: -0.9, decision_pace: -1, resource_strategy: -0.6, novelty_style: -0.7 },
    lines: {
      connection: 'You protect your energy and offer trust with care rather than rushing it.',
      rhythm: 'Like a stoneback tortoise, you know that steady progress can carry you a long way.',
      exploration: 'You prefer a dependable route and make changes when the moment truly calls for them.',
    },
  },
  {
    slug: 'skytrail-falcon',
    animalId: 'animal.synthetic.skytrail-falcon.v1',
    exhibitId: 'exhibit.synthetic.skytrail-falcon.v1',
    factId: 'fact.synthetic.skytrail-falcon.habitat.v1',
    values: { social_orientation: -0.1, activity_window: -0.8, risk_style: 0.9, decision_pace: 0.9, resource_strategy: -0.3, novelty_style: 0.9 },
    lines: {
      connection: 'You appreciate others while keeping enough independence to follow your own view.',
      rhythm: 'Like a skytrail falcon, you can recognize an opening and act with clear momentum.',
      exploration: 'Wide horizons energize you, and unfamiliar possibilities feel worth investigating.',
    },
  },
  {
    slug: 'grove-deer',
    animalId: 'animal.synthetic.grove-deer.v1',
    exhibitId: 'exhibit.synthetic.grove-deer.v1',
    factId: 'fact.synthetic.grove-deer.habitat.v1',
    values: { social_orientation: 0.7, activity_window: -0.5, risk_style: -0.6, decision_pace: -0.4, resource_strategy: 0.7, novelty_style: -0.3 },
    lines: {
      connection: 'You are attentive to the people around you and value a sense of shared belonging.',
      rhythm: 'Like a grove deer, you move with a calm awareness of both your needs and the group.',
      exploration: 'You welcome gentle change while keeping close to the things that help you feel grounded.',
    },
  },
  {
    slug: 'rainforest-gecko',
    animalId: 'animal.synthetic.rainforest-gecko.v1',
    exhibitId: 'exhibit.synthetic.rainforest-gecko.v1',
    factId: 'fact.synthetic.rainforest-gecko.habitat.v1',
    values: { social_orientation: 0.1, activity_window: 0.7, risk_style: 0.6, decision_pace: 0.2, resource_strategy: -0.1, novelty_style: 1 },
    lines: {
      connection: 'You can adapt to the people and places around you without losing your own character.',
      rhythm: 'Like a rainforest gecko, you find energy in moments that invite close attention.',
      exploration: 'Variety sparks your curiosity, and you are quick to notice a new surface to explore.',
    },
  },
];

const categoryForTrait: Readonly<Record<TraitKey, keyof SyntheticAnimalDefinition['lines']>> = {
  social_orientation: 'connection',
  activity_window: 'rhythm',
  risk_style: 'exploration',
  decision_pace: 'rhythm',
  resource_strategy: 'connection',
  novelty_style: 'exploration',
};

function lineId(slug: string, state: 'definitive' | 'preliminary', category: string): string {
  return `reveal.synthetic.${slug}.${state}.${category}`;
}

function vectorFor(animal: SyntheticAnimalDefinition): AnimalTraitVector {
  const traits = Object.fromEntries(TRAIT_KEYS.map((key) => {
    const category = categoryForTrait[key];
    return [key, {
      value: animal.values[key],
      evidenceConfidence: 0.9,
      evidenceFactIds: [animal.factId],
      definitiveRevealLineIds: [lineId(animal.slug, 'definitive', category)],
      preliminaryRevealLineIds: [lineId(animal.slug, 'preliminary', category)],
    }];
  })) as unknown as AnimalTraitVector['traits'];
  return {
    animalId: animal.animalId,
    exhibitId: animal.exhibitId,
    traitModelVersion: SYNTHETIC_TRAIT_MODEL_VERSION,
    traits,
    status: 'APPROVED',
  };
}

function mapping(
  questionId: string,
  optionId: string,
  contributions: QuestionOptionMapping['contributions'],
): QuestionOptionMapping {
  return {
    questionId,
    optionId,
    traitModelVersion: SYNTHETIC_TRAIT_MODEL_VERSION,
    contributions,
    status: 'APPROVED',
  };
}

export const SYNTHETIC_OPTION_MAPPINGS = Object.freeze([
  mapping('question.synthetic.river-glider.resting-place.v1', 'option.synthetic.river-glider.quiet-water.v1', { decision_pace: { value: -0.8, evidenceWeight: 0.5 }, activity_window: { value: 0.2, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.river-glider.resting-place.v1', 'option.synthetic.river-glider.shaded-path.v1', { decision_pace: { value: 0.4, evidenceWeight: 0.5 }, activity_window: { value: -0.3, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.canopy-hopper.exploring.v1', 'option.synthetic.canopy-hopper.look-first.v1', { risk_style: { value: -0.7, evidenceWeight: 0.5 }, decision_pace: { value: -0.7, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.canopy-hopper.exploring.v1', 'option.synthetic.canopy-hopper.try-route.v1', { risk_style: { value: 0.7, evidenceWeight: 0.5 }, decision_pace: { value: 0.7, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.meadow-sentinel.together.v1', 'option.synthetic.meadow-sentinel.gather.v1', { social_orientation: { value: 0.9, evidenceWeight: 0.5 }, risk_style: { value: 0.2, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.meadow-sentinel.together.v1', 'option.synthetic.meadow-sentinel.quiet.v1', { social_orientation: { value: -0.7, evidenceWeight: 0.5 }, risk_style: { value: -0.4, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.ember-fox.energy.v1', 'option.synthetic.ember-fox.evening.v1', { activity_window: { value: 0.9, evidenceWeight: 0.5 }, novelty_style: { value: 0.4, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.ember-fox.energy.v1', 'option.synthetic.ember-fox.morning.v1', { activity_window: { value: -0.9, evidenceWeight: 0.5 }, novelty_style: { value: -0.2, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.moonlit-owl.decide.v1', 'option.synthetic.moonlit-owl.observe.v1', { decision_pace: { value: -0.9, evidenceWeight: 0.5 }, activity_window: { value: 0.6, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.moonlit-owl.decide.v1', 'option.synthetic.moonlit-owl.respond.v1', { decision_pace: { value: 0.8, evidenceWeight: 0.5 }, activity_window: { value: -0.2, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.tidepool-otter.share.v1', 'option.synthetic.tidepool-otter.together.v1', { social_orientation: { value: 0.9, evidenceWeight: 0.5 }, resource_strategy: { value: 0.9, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.tidepool-otter.share.v1', 'option.synthetic.tidepool-otter.solo.v1', { social_orientation: { value: -0.7, evidenceWeight: 0.5 }, resource_strategy: { value: -0.5, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.stoneback-tortoise.change.v1', 'option.synthetic.stoneback-tortoise.familiar.v1', { risk_style: { value: -0.9, evidenceWeight: 0.5 }, decision_pace: { value: -0.8, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.stoneback-tortoise.change.v1', 'option.synthetic.stoneback-tortoise.new.v1', { risk_style: { value: 0.7, evidenceWeight: 0.5 }, decision_pace: { value: 0.5, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.skytrail-falcon.horizon.v1', 'option.synthetic.skytrail-falcon.unknown.v1', { novelty_style: { value: 0.9, evidenceWeight: 0.5 }, activity_window: { value: -0.4, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.skytrail-falcon.horizon.v1', 'option.synthetic.skytrail-falcon.known.v1', { novelty_style: { value: -0.7, evidenceWeight: 0.5 }, activity_window: { value: 0.2, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.grove-deer.resources.v1', 'option.synthetic.grove-deer.share.v1', { social_orientation: { value: 0.8, evidenceWeight: 0.5 }, resource_strategy: { value: 0.8, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.grove-deer.resources.v1', 'option.synthetic.grove-deer.reserve.v1', { social_orientation: { value: -0.3, evidenceWeight: 0.5 }, resource_strategy: { value: -0.8, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.rainforest-gecko.variety.v1', 'option.synthetic.rainforest-gecko.switch.v1', { novelty_style: { value: 1, evidenceWeight: 0.5 }, risk_style: { value: 0.6, evidenceWeight: 0.5 } }),
  mapping('question.synthetic.rainforest-gecko.variety.v1', 'option.synthetic.rainforest-gecko.master.v1', { novelty_style: { value: -0.6, evidenceWeight: 0.5 }, risk_style: { value: -0.4, evidenceWeight: 0.5 } }),
] satisfies QuestionOptionMapping[]);

export const SYNTHETIC_ANIMAL_VECTORS = Object.freeze(animals.map(vectorFor));

export const SYNTHETIC_REVEAL_LINES: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(animals.flatMap((animal) =>
    (Object.keys(animal.lines) as Array<keyof SyntheticAnimalDefinition['lines']>).flatMap((category) => [
      [lineId(animal.slug, 'definitive', category), animal.lines[category]],
      [lineId(animal.slug, 'preliminary', category), `A first connection suggests this: ${animal.lines[category]}`],
    ]))),
);

export const SYNTHETIC_TRAIT_MODEL: TraitModelBundle = Object.freeze({
  traitModelVersion: SYNTHETIC_TRAIT_MODEL_VERSION,
  formulaVersion: SYNTHETIC_FORMULA_VERSION,
  status: 'APPROVED',
  dimensions: Object.freeze(TRAIT_KEYS.map((key) => ({
    key,
    globalWeight: 1,
    explicitCoverageTarget: 2,
  }))),
  mappings: SYNTHETIC_OPTION_MAPPINGS,
  animalVectors: SYNTHETIC_ANIMAL_VECTORS,
  thresholds: Object.freeze({
    definitiveVisits: 10,
    definitiveAnswers: 6,
    definitiveCoveredDimensions: 4,
    definitiveCoverage: 0.6,
    definitiveConfidence: 0.65,
    preliminaryVisits: 3,
    preliminaryAnswers: 2,
    preliminaryCoveredDimensions: 2,
    tieEpsilon: 0.02,
  }),
});
