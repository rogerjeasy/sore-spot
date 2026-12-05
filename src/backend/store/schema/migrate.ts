/**
 * Schema migrations. Every statement is idempotent, so running them twice is harmless.
 * A migration is named once and never renamed; a new table is a new name, and a new
 * schema flag makes every installation run the pending ones on its next request.
 */
import { kvs } from '@forge/kvs';
import { migrationRunner } from '@forge/sql';
import { TABLES } from './tables';

const VERSION = 'v001';

const migrations = Object.entries(TABLES).reduce(
  (runner, [name, statement]) => runner.enqueue(`${VERSION}_create_${name}`, statement),
  migrationRunner,
);

let ready: Promise<void> | undefined;

/** Raised whenever a table is added. */
const SCHEMA_FLAG = 'schema:v006';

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
