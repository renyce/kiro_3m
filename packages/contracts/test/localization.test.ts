import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  LocalizationError,
  assertRequiredLocaleKeys,
  createEnglishLocaleCatalog,
  resolveFactualFragment,
  resolveLocaleKey,
  validateRequiredLocaleKeys,
  type FactRecord,
} from '../src/index.js';

const englishText = (key: string, text: string) => ({
  key,
  locale: 'en' as const,
  text,
});

const fact: FactRecord = {
  factId: 'fact-river-01',
  topics: ['habitat'],
  intents: ['where-it-lives'],
  variants: {
    general: englishText(
      'fact.river-01.general',
      'This animal spends much of its time near water.',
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
};

function hasIssue(issue: LocalizationError['issue']) {
  return (error: unknown): boolean =>
    error instanceof LocalizationError && error.issue === issue;
}

describe('English locale-key resolution', () => {
  it('resolves an exact English key from an immutable catalog', () => {
    const entry = englishText('wrapper.unavailable', 'Ask a nearby staff member.');
    const catalog = createEnglishLocaleCatalog([entry]);

    assert.deepEqual(resolveLocaleKey(catalog, entry.key, 'en'), entry);
    assert.equal(Object.isFrozen(catalog), true);
    assert.equal(Object.isFrozen(catalog.entries), true);
  });

  it('rejects duplicate keys and non-English catalog entries', () => {
    const entry = englishText('topic.habitat.label', 'Habitat');

    assert.throws(
      () => createEnglishLocaleCatalog([entry, entry]),
      hasIssue('DUPLICATE_LOCALE_KEY'),
    );
    assert.throws(
      () =>
        createEnglishLocaleCatalog([
          { ...entry, locale: 'fr', text: 'Habitat en français' },
        ]),
      hasIssue('LOCALE_MISMATCH'),
    );
  });

  it('does not fall back to English for an unsupported requested locale', () => {
    const catalog = createEnglishLocaleCatalog([
      englishText('topic.habitat.label', 'Habitat'),
    ]);

    assert.throws(
      () => resolveLocaleKey(catalog, 'topic.habitat.label', 'fr'),
      hasIssue('UNSUPPORTED_LOCALE'),
    );
  });
});

describe('missing locale-key validation', () => {
  it('reports all unique missing keys in request order', () => {
    const catalog = createEnglishLocaleCatalog([
      englishText('exhibit.river.commonName', 'River animal'),
    ]);

    assert.deepEqual(
      validateRequiredLocaleKeys(catalog, [
        'exhibit.river.commonName',
        'fact.river-01.general',
        'topic.habitat.label',
        'fact.river-01.general',
      ]),
      {
        valid: false,
        missingKeys: ['fact.river-01.general', 'topic.habitat.label'],
      },
    );
  });

  it('throws a typed error when required cached content is incomplete', () => {
    const catalog = createEnglishLocaleCatalog([]);

    assert.throws(
      () => assertRequiredLocaleKeys(catalog, ['wrapper.unavailable']),
      hasIssue('MISSING_LOCALE_KEY'),
    );
  });
});

describe('fail-closed factual locale handling', () => {
  it('returns only the exact approved factual variant', () => {
    assert.deepEqual(
      resolveFactualFragment(fact, 'general', 'en'),
      fact.variants.general,
    );
  });

  it('does not substitute the general variant when a requested variant is absent', () => {
    assert.throws(
      () => resolveFactualFragment(fact, 'enthusiast', 'en'),
      hasIssue('MISSING_FACT_VARIANT'),
    );
  });

  it('rejects a mismatched factual locale instead of using it as fallback', () => {
    const mismatchedFact = {
      ...fact,
      variants: {
        general: {
          ...fact.variants.general,
          locale: 'fr',
        },
      },
    } as unknown as FactRecord;

    assert.throws(
      () => resolveFactualFragment(mismatchedFact, 'general', 'en'),
      hasIssue('LOCALE_MISMATCH'),
    );
  });
});
