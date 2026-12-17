/**
 * An answer confirmed again at a new head commit is a new confirmation row: one per answer and
 * head, not one per answer, or the second would be dropped as a duplicate without a word.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/backend/store/schema/migrate.ts', 'utf8');

describe('the confirmation table', () => {
  it('keeps one confirmation per answer and head commit', () => {
    expect(source).toContain('ALTER TABLE confirmation DROP INDEX uq_confirmation');
    expect(source).toContain(
      'ALTER TABLE confirmation ADD UNIQUE KEY uq_confirmation_head (answer_id, head_sha)',
    );
  });
});

describe('a confirmation with no head commit', () => {
  it('is kept as an empty head, so the key holds one per answer, existing rows first', () => {
    const update = source.indexOf("UPDATE confirmation SET head_sha = '' WHERE head_sha IS NULL");
    const notNull = source.indexOf(
      "ALTER TABLE confirmation MODIFY COLUMN head_sha VARCHAR(64) NOT NULL DEFAULT ''",
    );
    expect(update).toBeGreaterThan(0);
    expect(notNull).toBeGreaterThan(update);
  });
});
