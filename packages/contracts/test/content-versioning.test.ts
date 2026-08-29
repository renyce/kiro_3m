import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ContentCompatibilityError,
  ContentVersionSchema,
  ImmutableContentIdentifierSchema,
  ImmutableContentRecordIdSchema,
  SchemaVersionSchema,
  assertContentCompatibility,
  checkContentCompatibility,
  createImmutableContentIdentifier,
  isSchemaVersionCompatible,
} from '../src/index.js';

const compatibleScope = {
  schemaVersion: '1.1.4',
  contentVersion: 'pilot-2026-01',
  locale: 'en',
  exhibitId: 'exhibit-river-01',
};

const expectation = {
  supportedSchemaVersion: '1.2.0',
  contentVersion: 'pilot-2026-01',
  locale: 'en',
  exhibitId: 'exhibit-river-01',
};

describe('schema version compatibility', () => {
  it('accepts valid Semantic Versions and rejects malformed versions', () => {
    assert.equal(SchemaVersionSchema.safeParse('1.2.3').success, true);
    assert.equal(
      SchemaVersionSchema.safeParse('1.2.3-preview.1+build.9').success,
      true,
    );
    assert.equal(SchemaVersionSchema.safeParse('v1.2.3').success, false);
    assert.equal(SchemaVersionSchema.safeParse('1.2').success, false);
    assert.equal(SchemaVersionSchema.safeParse('01.2.3').success, false);
  });

  it('accepts stable schemas from the same major through the supported minor', () => {
    assert.equal(isSchemaVersionCompatible('1.0.99', '1.2.0'), true);
    assert.equal(isSchemaVersionCompatible('1.2.7', '1.2.0'), true);
    assert.equal(
      isSchemaVersionCompatible('1.2.7+publisher.4', '1.2.0+client.8'),
      true,
    );
  });

  it('rejects newer minor, different major, and malformed schema versions', () => {
    assert.equal(isSchemaVersionCompatible('1.3.0', '1.2.9'), false);
    assert.equal(isSchemaVersionCompatible('2.0.0', '1.9.9'), false);
    assert.equal(isSchemaVersionCompatible('current', '1.2.0'), false);
    assert.equal(isSchemaVersionCompatible('1.2.0', 'invalid'), false);
  });

  it('isolates prerelease schemas from stable and non-matching preview contracts', () => {
    assert.equal(isSchemaVersionCompatible('1.2.0-preview.1', '1.2.0'), false);
    assert.equal(isSchemaVersionCompatible('1.2.0', '1.2.0-preview.1'), false);
    assert.equal(
      isSchemaVersionCompatible('1.2.0-preview.1+build.2', '1.2.0-preview.1'),
      true,
    );
    assert.equal(
      isSchemaVersionCompatible('1.2.0-preview.1', '1.2.0-preview.2'),
      false,
    );
  });
});

describe('immutable content identifiers', () => {
  it('accepts stable publication and record identifiers', () => {
    assert.equal(ContentVersionSchema.parse('pilot-2026-01'), 'pilot-2026-01');
    assert.equal(
      ImmutableContentRecordIdSchema.parse('fact.river_otter~01'),
      'fact.river_otter~01',
    );
  });

  it('rejects moving aliases and path-like identifiers', () => {
    for (const alias of ['active', 'CURRENT', 'draft', 'head', 'latest']) {
      assert.equal(ContentVersionSchema.safeParse(alias).success, false);
      assert.equal(ImmutableContentRecordIdSchema.safeParse(alias).success, false);
    }

    for (const identifier of ['facts/river-01', '../fact-01', 'fact?id=1']) {
      assert.equal(
        ImmutableContentRecordIdSchema.safeParse(identifier).success,
        false,
      );
    }
  });

  it('creates a frozen exhibit-scoped identity with version and locale', () => {
    const identifier = createImmutableContentIdentifier({
      kind: 'FACT',
      recordId: 'fact-river-01',
      contentVersion: 'pilot-2026-01',
      locale: 'en',
      exhibitId: 'exhibit-river-01',
    });

    assert.equal(Object.isFrozen(identifier), true);
    assert.deepEqual(identifier, {
      kind: 'FACT',
      recordId: 'fact-river-01',
      contentVersion: 'pilot-2026-01',
      locale: 'en',
      exhibitId: 'exhibit-river-01',
    });
    assert.throws(() => {
      (identifier as { recordId: string }).recordId = 'fact-replaced';
    }, TypeError);
  });

  it('requires exhibit scope except for globally reviewed wrappers', () => {
    assert.equal(
      ImmutableContentIdentifierSchema.safeParse({
        kind: 'FACT',
        recordId: 'fact-river-01',
        contentVersion: 'pilot-2026-01',
        locale: 'en',
      }).success,
      false,
    );
    assert.equal(
      ImmutableContentIdentifierSchema.safeParse({
        kind: 'WRAPPER',
        recordId: 'wrapper.direct',
        contentVersion: 'pilot-2026-01',
        locale: 'en',
      }).success,
      true,
    );
    assert.equal(
      ImmutableContentIdentifierSchema.safeParse({
        kind: 'WRAPPER',
        recordId: 'wrapper.direct',
        contentVersion: 'pilot-2026-01',
        locale: 'en',
        exhibitId: 'exhibit-river-01',
      }).success,
      false,
    );
  });
});

describe('content scope compatibility', () => {
  it('accepts an exact content, locale, and exhibit scope on a readable schema', () => {
    assert.deepEqual(
      checkContentCompatibility(compatibleScope, expectation),
      { compatible: true },
    );
    assert.doesNotThrow(() =>
      assertContentCompatibility(compatibleScope, expectation),
    );
  });

  it('fails closed with a specific issue for each incompatible boundary', () => {
    assert.deepEqual(
      checkContentCompatibility(
        { ...compatibleScope, schemaVersion: '2.0.0' },
        expectation,
      ),
      {
        compatible: false,
        issue: 'UNSUPPORTED_SCHEMA_VERSION',
        expected: '1.2.0',
        actual: '2.0.0',
      },
    );
    assert.equal(
      checkContentCompatibility(
        { ...compatibleScope, contentVersion: 'pilot-2026-02' },
        expectation,
      ).compatible,
      false,
    );
    assert.equal(
      checkContentCompatibility(
        { ...compatibleScope, locale: 'fr' },
        expectation,
      ).compatible,
      false,
    );
    assert.equal(
      checkContentCompatibility(
        { ...compatibleScope, exhibitId: 'exhibit-forest-01' },
        expectation,
      ).compatible,
      false,
    );
  });

  it('throws a typed compatibility error without exposing compatible content', () => {
    assert.throws(
      () =>
        assertContentCompatibility(
          { ...compatibleScope, contentVersion: 'pilot-2025-12' },
          expectation,
        ),
      (error: unknown) => {
        assert.equal(error instanceof ContentCompatibilityError, true);
        assert.equal(
          (error as ContentCompatibilityError).issue,
          'CONTENT_VERSION_MISMATCH',
        );
        return true;
      },
    );
  });
});
