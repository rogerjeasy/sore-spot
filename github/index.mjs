// @ts-check
/**
 * Sore Spot for GitHub. Runs with Node alone: no install step and no packages, only
 * node:crypto, node:fs, node:child_process (git, for backfill) and fetch. See README.md.
 */
import { readFileSync } from 'node:fs';
import { logger, workflowFiles } from './src/context.mjs';
import { realDeps, runMode } from './src/modes.mjs';

const env = process.env;
const log = logger();

/** The event that started the workflow, as GitHub wrote it. */
function readEvent() {
  try {
    return env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')) : {};
  } catch {
    return {};
  }
}

try {
  const deps = realDeps({ env, event: readEvent(), log, files: workflowFiles(env) });
  process.exitCode = await runMode(deps);
} catch (error) {
  log.error(`Sore Spot failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
