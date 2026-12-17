// @ts-check
/**
 * The action's three jobs, by mode. Everything it needs comes in as `deps`, so each mode can
 * be run in a test with a GitHub and a Sore Spot that are not real.
 */
import { execFileSync } from 'node:child_process';
import { backfill } from './backfill.mjs';
import { callBridge } from './bridge.mjs';
import { check } from './check.mjs';
import { readInputs, readRun } from './context.mjs';
import { gitHub } from './github.mjs';
import { deployment, fixFiles } from './report.mjs';

/**
 * @typedef {object} Deps
 * @property {import('./context.mjs').Inputs} inputs
 * @property {import('./types').RunContext} run
 * @property {import('./types').GitHubEvent} event
 * @property {ReturnType<typeof gitHub>} gh
 * @property {(request: object) => Promise<any>} bridge
 * @property {import('./context.mjs').Log} log
 * @property {(name: string, value: string) => void} setOutput
 * @property {(markdown: string) => void} summary
 * @property {(args: string[]) => string} git Runs git in the checkout, and returns what it printed.
 * @property {(ms: number) => Promise<void>} sleep
 * @property {() => number} now The time, in milliseconds: the check's wait reads it.
 */

const MODES = { check, 'fix-files': fixFiles, deployment, backfill };
/** Reports never fail the workflow: the deploy, or the merge, already happened. */
const REPORTS = new Set([fixFiles, deployment]);

/**
 * No address or secret reached this run, as on a pull request from a fork. Nothing is sent. A
 * check fails closed, like an unreachable Sore Spot, unless the workflow sets fail-open.
 * @param {Deps} deps
 * @param {boolean} checking
 */
function noSecrets(deps, checking) {
  const why = checking
    ? 'Set the two repository secrets; a pull request from a fork gets none.'
    : 'Set the two repository secrets SORE_SPOT_BRIDGE_URL and SORE_SPOT_BRIDGE_SECRET.';
  const said = `No bridge address or secret is available to this run, so nothing was sent. ${why}`;
  if (!checking) {
    deps.log.notice(said);
    return 0;
  }
  const passes = deps.inputs.failOpen;
  deps.setOutput('passes', String(passes));
  deps.setOutput('outcome', 'not_checked');
  if (passes) deps.log.notice(`${said} The check passes: fail-open is set.`);
  else deps.log.error(`${said} Nothing was checked, so the check does not pass.`);
  return passes ? 0 : 1;
}

/**
 * @param {Deps} deps
 * @returns {Promise<number>} The step's exit code.
 */
export async function runMode(deps) {
  const { inputs, log } = deps;
  const mode = MODES[/** @type {keyof typeof MODES} */ (inputs.mode)];
  if (!mode) {
    log.error(
      `The input "mode" is check, fix-files, deployment or backfill, not "${inputs.mode}".`,
    );
    return 1;
  }
  const paired = Boolean(inputs.bridgeUrl && inputs.bridgeSecret);
  // A dry run of backfill sends nothing, so it needs no secret: it shows what would be sent.
  if (!paired && mode === backfill && !inputs.dryRun) {
    log.error(
      'No bridge address or secret is available to this run, so nothing was sent. Set SORE_SPOT_BRIDGE_URL and SORE_SPOT_BRIDGE_SECRET, or set dry-run: true to see what would be sent.',
    );
    return 1;
  }
  if (!paired && mode !== backfill) return noSecrets(deps, mode === check);
  if (!REPORTS.has(mode)) return mode(deps);
  // A report never fails the workflow: the deploy, or the merge, already happened.
  try {
    return await mode(deps);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    log.warning(`Sore Spot could not be told (${why}). Nothing was recorded.`);
    return 0;
  }
}

/**
 * The real thing: GitHub's environment, its API, and the paired bridge.
 * @param {object} options
 * @param {import('./context.mjs').Env} options.env
 * @param {import('./types').GitHubEvent} options.event
 * @param {import('./context.mjs').Log} options.log
 * @param {{ setOutput: Deps['setOutput']; summary: Deps['summary'] }} options.files
 * @param {typeof fetch} [options.fetchImpl]
 * @returns {Deps}
 */
export function realDeps({ env, event, log, files, fetchImpl = fetch }) {
  const inputs = readInputs(env);
  return {
    inputs,
    run: readRun(env),
    event,
    gh: gitHub({ token: inputs.token, apiUrl: env.GITHUB_API_URL, fetchImpl }),
    bridge: (request) =>
      callBridge({ url: inputs.bridgeUrl, secret: inputs.bridgeSecret, request, fetchImpl }),
    log,
    ...files,
    git: (args) =>
      execFileSync('git', args, {
        cwd: env.GITHUB_WORKSPACE || undefined,
        encoding: 'utf8',
        maxBuffer: 512 * 1024 * 1024,
      }),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
  };
}
