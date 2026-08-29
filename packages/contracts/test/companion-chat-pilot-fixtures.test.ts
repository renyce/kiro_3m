import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ChatWrapperBundleSchema,
  ExhibitContentBundleSchema,
  SYNTHETIC_PILOT_CONTENT_VERSION,
  SYNTHETIC_PILOT_FIXTURE_NOTICE,
  SYNTHETIC_PILOT_LOCALE,
  SYNTHETIC_PILOT_SCHEMA_VERSION,
  syntheticCanopyHopperOptions,
  syntheticCanopyHopperQuestion,
  syntheticPilotExhibits,
  syntheticPilotManifest,
  syntheticPilotSources,
  syntheticPilotWrapperBundle,
  syntheticRiverGliderOptions,
  syntheticRiverGliderQuestion,
} from '../src/index.js';

describe('synthetic Companion Chat pilot fixtures', () => {
  it('conforms every exhibit and wrapper to the shared contracts', () => {
    for (const exhibit of syntheticPilotExhibits) {
      assert.equal(ExhibitContentBundleSchema.safeParse(exhibit).success, true);
    }

    assert.equal(
      ChatWrapperBundleSchema.safeParse(syntheticPilotWrapperBundle).success,
      true,
    );
  });

  it('keeps placeholder animals and citations visibly synthetic', () => {
    assert.equal(
      syntheticPilotManifest.fixtureNotice,
      SYNTHETIC_PILOT_FIXTURE_NOTICE,
    );

    for (const exhibit of syntheticPilotExhibits) {
      assert.match(exhibit.exhibitId, /\.synthetic\./);
      assert.match(exhibit.animalId, /\.synthetic\./);
      assert.match(exhibit.commonName.key, /\.synthetic\./);
      for (const fact of exhibit.facts) {
        assert.match(fact.factId, /\.synthetic\./);
      }
    }

    for (const source of Object.values(syntheticPilotSources)) {
      assert.equal(source.publisher, 'Synthetic Pilot Editorial Fixture');
      assert.equal(new URL(source.uri).hostname, 'fixtures.invalid');
    }
  });

  it('links one approved question and its immutable options to each lead fact', () => {
    const optionFixtures = [
      syntheticRiverGliderOptions,
      syntheticCanopyHopperOptions,
    ];
    const questionFixtures = [
      syntheticRiverGliderQuestion,
      syntheticCanopyHopperQuestion,
    ];

    for (const [index, exhibit] of syntheticPilotExhibits.entries()) {
      const question = questionFixtures[index];
      const options = optionFixtures[index];
      assert.ok(question);
      assert.ok(options);

      const leadFact = exhibit.facts.find(
        (fact) => fact.factId === exhibit.leadFactId,
      );
      assert.ok(leadFact);
      assert.equal(leadFact.status, 'APPROVED');
      assert.equal(exhibit.behavioralQuestion, question);
      assert.equal(question.learningFactId, exhibit.leadFactId);
      assert.equal(question.status, 'APPROVED');
      assert.equal(question.options, options);
      assert.ok(options.length >= 2);
      assert.equal(
        new Set(options.map((option) => option.optionId)).size,
        options.length,
      );
    }
  });

  it('provides traceable approved variants and explained enthusiast terms', () => {
    for (const exhibit of syntheticPilotExhibits) {
      for (const fact of exhibit.facts) {
        assert.equal(fact.status, 'APPROVED');
        assert.ok(fact.curatorId);
        assert.ok(fact.reviewerId);
        assert.ok(fact.approvedAt);
        assert.ok(fact.source.title);
        assert.equal(fact.variants.general.locale, SYNTHETIC_PILOT_LOCALE);
        if (fact.variants.firstPerson) {
          assert.equal(fact.variants.firstPerson.locale, SYNTHETIC_PILOT_LOCALE);
        }
      }
    }

    const enthusiastText = syntheticPilotExhibits
      .flatMap((exhibit) => exhibit.facts)
      .map((fact) => fact.variants.enthusiast?.text ?? '')
      .join(' ');
    assert.match(enthusiastText, /crepuscular, which means/);
    assert.match(enthusiastText, /arboreal habitat, meaning/);
    assert.match(enthusiastText, /enrichment, which means/);
  });

  it('covers direct, closest, unavailable, and safety response modes', () => {
    const coveredModes = new Set(
      syntheticPilotWrapperBundle.wrappers.flatMap(
        (wrapper) => wrapper.allowedModes,
      ),
    );

    assert.deepEqual(
      [...coveredModes].sort(),
      ['CLOSEST', 'DIRECT', 'SAFETY_REDIRECT', 'UNAVAILABLE'].sort(),
    );
    assert.ok(
      syntheticPilotWrapperBundle.wrappers.every(
        (wrapper) => wrapper.status === 'APPROVED',
      ),
    );
  });

  it('maps the active manifest one-to-one to English exhibit fixtures', () => {
    assert.equal(
      syntheticPilotManifest.schemaVersion,
      SYNTHETIC_PILOT_SCHEMA_VERSION,
    );
    assert.equal(
      syntheticPilotManifest.contentVersion,
      SYNTHETIC_PILOT_CONTENT_VERSION,
    );
    assert.equal(syntheticPilotManifest.locale, SYNTHETIC_PILOT_LOCALE);
    assert.equal(
      syntheticPilotManifest.exhibits.length,
      syntheticPilotExhibits.length,
    );
    assert.equal(
      new Set(
        syntheticPilotManifest.exhibits.map(
          (entry) => entry.opaqueExhibitCode,
        ),
      ).size,
      syntheticPilotManifest.exhibits.length,
    );

    for (const exhibit of syntheticPilotExhibits) {
      const entry = syntheticPilotManifest.exhibits.find(
        (candidate) => candidate.exhibitId === exhibit.exhibitId,
      );
      assert.ok(entry);
      assert.equal(entry.animalId, exhibit.animalId);
      assert.equal(entry.opaqueExhibitCode, exhibit.opaqueExhibitCode);
      assert.equal(entry.status, 'APPROVED');
      assert.match(entry.bundleIntegritySha256, /^sha256:[a-f0-9]{64}$/);
      assert.match(entry.bundleKey, /\/en\//);
    }
  });
});
