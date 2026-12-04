/**
 * Schema migrations. Every statement is idempotent, so running them twice is harmless.
 * Adding storage later is a major version that every admin must approve again, so the
 * first release already creates every table the design needs.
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

const SCHEMA_FLAG = `schema:${VERSION}`;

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
