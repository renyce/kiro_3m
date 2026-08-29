import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fc from 'fast-check';

import {
  CuratedChatResponseSchema,
  ExhibitContentBundleSchema,
  LocalizedTextSchema,
  type ExhibitContentBundle,
} from '../src/index.js';

const text = (key: string, value: string) => ({
  key,
  locale: 'en' as const,
  text: value,
});

const validBundle: ExhibitContentBundle = {
  schemaVersion: '1.0.0',
  contentVersion: 'pilot-2026-01',
  exhibitId: 'exhibit-river-01',
  animalId: 'animal-river-01',
  opaqueExhibitCode: 'fP9x3Qv7',
  locale: 'en',
  commonName: text('exhibit.river.commonName', 'River animal'),
  status: 'APPROVED',
  effectiveAt: '2026-01-15T10:00:00Z',
  leadFactId: 'fact-river-01',
  facts: [
    {
      factId: 'fact-river-01',
      topics: ['habitat'],
      intents: ['where-it-lives'],
      variants: {
        general: text(
          'fact.river-01.general',
          'This animal spends much of its time near water.',
        ),
        enthusiast: text(
          'fact.river-01.enthusiast',
          'Its habitat includes riverbanks and nearby vegetation.',
        ),
        firstPerson: text(
          'fact.river-01.firstPerson',
          'You can often find animals like me near the water.',
        ),
      },
      source: {
        title: 'Synthetic pilot source',
        publisher: 'Wildlife Whisper Test Editorial',
        accessedAt: '2026-01-10T09:00:00Z',
      },
      curatorId: 'curator-01',
      reviewerId: 'reviewer-01',
      approvedAt: '2026-01-12T09:00:00Z',
      status: 'APPROVED',
    },
  ],
  behavioralQuestion: {
    questionId: 'question-river-01',
    learningFactId: 'fact-river-01',
    promptGeneral: text(
      'question.river-01.general',
      'When you need a break, which place sounds best?',
    ),
    options: [
      {
        optionId: 'option-near-water',
        label: text('question.river-01.option.water', 'Near the water'),
      },
      {
        optionId: 'option-shady-trail',
        label: text('question.river-01.option.trail', 'On a shady trail'),
      },
    ],
    traitMappingVersion: 'traits-1',
    status: 'APPROVED',
  },
  safeTopicSuggestions: [
    {
      topicKey: 'topic.habitat',
      label: text('topic.habitat.label', 'Habitat'),
    },
  ],
  sourceManifestHash: 'sha256:test-manifest-hash',
};

describe('ExhibitContentBundleSchema', () => {
  it('accepts one locale-tagged lead fact and one curated behavioral question', () => {
    const parsed = ExhibitContentBundleSchema.parse(validBundle);

    assert.equal(parsed.locale, 'en');
    assert.equal(parsed.facts[0]?.factId, parsed.leadFactId);
    assert.equal(
      parsed.behavioralQuestion.learningFactId,
      parsed.leadFactId,
    );
    assert.equal(parsed.behavioralQuestion.options.length, 2);
  });

  it('rejects an array of runtime-generated behavioral questions', () => {
    const invalid = {
      ...validBundle,
      behavioralQuestion: [validBundle.behavioralQuestion],
    };

    assert.equal(ExhibitContentBundleSchema.safeParse(invalid).success, false);
  });

  it('rejects factual variants without complete provenance', () => {
    const { reviewerId: _reviewerId, ...factWithoutReviewer } =
      validBundle.facts[0]!;
    const invalid = { ...validBundle, facts: [factWithoutReviewer] };

    assert.equal(ExhibitContentBundleSchema.safeParse(invalid).success, false);
  });
});

describe('CuratedChatResponseSchema', () => {
  it('accepts exact, keyed approved fragments in a structured response', () => {
    const response = {
      requestId: 'request-01',
      exhibitId: validBundle.exhibitId,
      contentVersion: validBundle.contentVersion,
      locale: 'en',
      mode: 'DIRECT',
      wrapperId: 'wrapper.direct.answer',
      fragments: [
        {
          factId: 'fact-river-01',
          variant: 'general',
          locale: 'en',
          textKey: 'fact.river-01.general',
          exactText:
            'This animal spends much of its time near water.',
        },
      ],
      suggestedTopicKeys: ['topic.habitat'],
      expiresAt: '2026-01-16T10:00:00Z',
    };

    assert.equal(CuratedChatResponseSchema.safeParse(response).success, true);
  });

  it('rejects unstructured additions that could carry model-authored prose', () => {
    const response = {
      requestId: 'request-01',
      exhibitId: validBundle.exhibitId,
      contentVersion: validBundle.contentVersion,
      locale: 'en',
      mode: 'UNAVAILABLE',
      wrapperId: 'wrapper.unavailable',
      fragments: [],
      suggestedTopicKeys: [],
      expiresAt: '2026-01-16T10:00:00Z',
      generatedAnswer: 'Unreviewed prose',
    };

    assert.equal(CuratedChatResponseSchema.safeParse(response).success, false);
  });
});

describe('locale-keyed content properties', () => {
  it('accepts keyed English text and rejects every unsupported locale', () => {
    /** Validates: Requirements 9.4 */
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/),
        fc.string({ minLength: 1 }).filter((value) => value.trim().length > 0),
        fc.constantFrom('fr', 'es', 'de', 'en-US'),
        (suffix, value, unsupportedLocale) => {
          const localized = {
            key: `fact.generated.${suffix}`,
            locale: 'en',
            text: value,
          };

          assert.equal(LocalizedTextSchema.safeParse(localized).success, true);
          assert.equal(
            LocalizedTextSchema.safeParse({
              ...localized,
              locale: unsupportedLocale,
            }).success,
            false,
          );
        },
      ),
    );
  });
});
