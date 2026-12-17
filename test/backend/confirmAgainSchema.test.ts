/**
 * An answer confirmed again at a new head commit is a new confirmation row: one per answer and
 * head, not one per answer, or the second would be dropped as a duplicate without a word.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const source = readFileSync('src/backend/store/schema/migrate.ts', 'utf8');

/** Every migration, in the order the runner is given them. */
const queued = vi.hoisted(() => [] as Array<{ name: string; statement: string }>);
vi.mock('@forge/sql', () => {
  const runner = {
    enqueue: (name: string, statement: string) => {
      queued.push({ name, statement });
      return runner;
    },
    run: async () => [],
  };
  return { migrationRunner: runner };
});
vi.mock('@forge/kvs', () => ({ kvs: { get: async () => true, set: async () => undefined } }));
await import('../../src/backend/store/schema/migrate');
const at = (part: string) => queued.findIndex((each) => each.statement.includes(part));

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

describe('confirmations with no head commit kept while the old key was gone', () => {
  it('leave one per answer, the oldest, before the empty head and its key', () => {
    const repeated = queued.find(
      (each) => each.name === 'v012_drop_repeated_headless_confirmations',
    );
    const beside = queued.find((each) => each.name === 'v013_drop_headless_beside_empty');
    expect(repeated?.statement).toMatch(
      /^DELETE later FROM confirmation AS later JOIN confirmation AS earlier/,
    );
    expect(repeated?.statement).toContain('later.head_sha IS NULL');
    expect(repeated?.statement).toContain('earlier.head_sha IS NULL');
    expect(repeated?.statement).toContain(
      '(earlier.at < later.at OR (earlier.at = later.at AND earlier.id < later.id))',
    );
    expect(beside?.statement).toMatch(/^DELETE headless FROM confirmation AS headless JOIN/);
    expect(beside?.statement).toContain("kept.head_sha = ''");
    const fill = at("UPDATE confirmation SET head_sha = ''");
    const notNull = at('MODIFY COLUMN head_sha VARCHAR(64) NOT NULL');
    expect(at('DELETE later')).toBeGreaterThan(at('DROP INDEX uq_confirmation'));
    expect(at('DELETE headless')).toBeGreaterThan(at('DELETE later'));
    expect(fill).toBeGreaterThan(at('DELETE headless'));
    expect(notNull).toBeGreaterThan(fill);
  });
});
