/**
 * Schema migrations. Every statement is idempotent, so running them twice is harmless.
 * A migration is named once and never renamed; a new table is a new name, and a new
 * schema flag makes every installation run the pending ones on its next request.
 */
import { kvs } from '@forge/kvs';
import { migrationRunner } from '@forge/sql';
import { TABLES } from './tables';

const VERSION = 'v001';

/**
 * Changes to tables that already exist, run in order after every table is created. Each is
 * safe to run again.
 */
const CHANGES: ReadonlyArray<[name: string, statement: string]> = [
  // A file proposed by a merged pull request has the source 'pull_request': twelve characters.
  [
    'v002_widen_footprint_entry_source',
    'ALTER TABLE footprint_entry MODIFY COLUMN source VARCHAR(16) NOT NULL',
  ],
  // One run holds an effect at a time; a claim older than fifteen minutes is a dead run's.
  ['v003_add_effect_claimed_at', 'ALTER TABLE effect ADD COLUMN claimed_at VARCHAR(24) NULL'],
];

const migrations = CHANGES.reduce(
  (runner, [name, statement]) => runner.enqueue(name, statement),
  Object.entries(TABLES).reduce(
    (runner, [name, statement]) => runner.enqueue(`${VERSION}_create_${name}`, statement),
    migrationRunner,
  ),
);

let ready: Promise<void> | undefined;

/** Raised whenever a table or a change is added. */
const SCHEMA_FLAG = 'schema:v008';

/** Runs every pending migration. Called on install, and by the first request if needed. */
export async function runMigrations(): Promise<void> {
  const applied = await migrations.run();
  await kvs.set(SCHEMA_FLAG, true);
  if (applied.length > 0) console.info(`migrations applied: ${applied.length}`);
}

async function run(): Promise<void> {
  if (await kvs.get(SCHEMA_FLAG)) return;
  await runMigrations();
}

/**
 * Makes sure the schema exists before the first read of an invocation. A warm runtime
 * remembers the answer; a cold one reads a single flag, so the cost is paid once.
 */
export function ensureSchema(): Promise<void> {
  ready ??= run().catch((error: unknown) => {
    ready = undefined;
    throw error;
  });
  return ready;
}
