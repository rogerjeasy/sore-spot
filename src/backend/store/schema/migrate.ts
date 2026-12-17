/**
 * Schema migrations. Forge's migration runner records each named migration once it has run,
 * so a migration is not run twice; the statements themselves are not all idempotent (an
 * ALTER TABLE ... ADD COLUMN fails if run again by hand). A migration is named once and never
 * renamed; a new table is a new name, and a new
 * schema flag makes every installation run the pending ones on its next request.
 */
import { kvs } from '@forge/kvs';
import { migrationRunner } from '@forge/sql';
import { perInstallation } from '../../installation';
import { TABLES } from './tables';

const VERSION = 'v001';

/**
 * Changes to tables that already exist, run in order after every table is created. Each runs
 * once: the runner keeps its name when it has run.
 */
const CHANGES: ReadonlyArray<[name: string, statement: string]> = [
  // A file proposed by a merged pull request has the source 'pull_request': twelve characters.
  [
    'v002_widen_footprint_entry_source',
    'ALTER TABLE footprint_entry MODIFY COLUMN source VARCHAR(16) NOT NULL',
  ],
  // One run holds an effect at a time; a claim older than fifteen minutes is a dead run's.
  ['v003_add_effect_claimed_at', 'ALTER TABLE effect ADD COLUMN claimed_at VARCHAR(24) NULL'],
  // A follow-up taken out of Done: a deployment before then no longer counts for it.
  [
    'v004_add_work_item_reopened_at',
    'ALTER TABLE work_item ADD COLUMN reopened_at VARCHAR(24) NULL',
  ],
  // An answer stands for the places it was given for: their footprint entries, as JSON.
  ['v005_add_answer_places', 'ALTER TABLE answer ADD COLUMN places TEXT NULL'],
  // The first time Jira's deployment search was asked about a follow-up and found none: a
  // deployment found after it is dated by the pulse that found it; one found before is not.
  [
    'v006_add_work_item_deployment_looked_at',
    'ALTER TABLE work_item ADD COLUMN deployment_looked_at VARCHAR(24) NULL',
  ],
  // An answer given while a pull request's check waited stands for that pull request alone.
  ['v007_add_answer_pull_request', 'ALTER TABLE answer ADD COLUMN pull_request VARCHAR(300) NULL'],
  // The head commit an answer was given at, and the one its confirmation was given at: on an
  // agent's pull request, a new commit after the confirmation asks again.
  ['v008_add_answer_head_sha', 'ALTER TABLE answer ADD COLUMN head_sha VARCHAR(64) NULL'],
  [
    'v009_add_confirmation_head_sha',
    'ALTER TABLE confirmation ADD COLUMN head_sha VARCHAR(64) NULL',
  ],
  // An answer confirmed at an older head may be confirmed again at the current one: a new row
  // per answer and head commit, so the unique key moves from the answer to the pair.
  [
    'v010_add_confirmation_head_key',
    'ALTER TABLE confirmation ADD UNIQUE KEY uq_confirmation_head (answer_id, head_sha)',
  ],
  ['v011_drop_confirmation_once', 'ALTER TABLE confirmation DROP INDEX uq_confirmation'],
  // No head commit is an empty one, never NULL: the key then holds one confirmation per answer
  // with none, as the old key did. Existing rows first: rows with no head kept while the old key
  // was gone (NULLs never clash in a key) are cut to the oldest per answer, and one beside an
  // empty head goes, or filling them in would break the key and fail here on every run.
  [
    'v012_drop_repeated_headless_confirmations',
    'DELETE later FROM confirmation AS later JOIN confirmation AS earlier' +
      ' ON earlier.answer_id = later.answer_id' +
      ' WHERE later.head_sha IS NULL AND earlier.head_sha IS NULL' +
      ' AND (earlier.at < later.at OR (earlier.at = later.at AND earlier.id < later.id))',
  ],
  [
    'v013_drop_headless_beside_empty',
    'DELETE headless FROM confirmation AS headless JOIN confirmation AS kept' +
      " ON kept.answer_id = headless.answer_id AND kept.head_sha = ''" +
      ' WHERE headless.head_sha IS NULL',
  ],
  ['v014_fill_confirmation_head', "UPDATE confirmation SET head_sha = '' WHERE head_sha IS NULL"],
  [
    'v015_confirmation_head_not_null',
    "ALTER TABLE confirmation MODIFY COLUMN head_sha VARCHAR(64) NOT NULL DEFAULT ''",
  ],
];

const migrations = CHANGES.reduce(
  (runner, [name, statement]) => runner.enqueue(name, statement),
  Object.entries(TABLES).reduce(
    (runner, [name, statement]) => runner.enqueue(`${VERSION}_create_${name}`, statement),
    migrationRunner,
  ),
);

/** Each installation has its own database: one site's schema says nothing of another's. */
const ready = perInstallation<Promise<void>>();

/** Raised whenever a table or a change is added. */
const SCHEMA_FLAG = 'schema:v020';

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
 * remembers the answer for its installation; a cold one reads a single flag, so the cost is
 * paid once.
 */
export function ensureSchema(): Promise<void> {
  const known = ready.get();
  if (known) return known;
  const running = run().catch((error: unknown) => {
    ready.clear();
    throw error;
  });
  ready.set(running);
  return running;
}
