// @ts-check
/**
 * The action's three jobs, by mode. Everything it needs comes in as `deps`, so each mode can
 * be run in a test with a GitHub and a Sore Spot that are not real.
 */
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
 */

const MODES = { check, 'fix-files': fixFiles, deployment };

/**
 * @param {Deps} deps
 * @returns {Promise<number>} The step's exit code.
 */
export async function runMode(deps) {
  const { inputs, log } = deps;
  const mode = MODES[/** @type {keyof typeof MODES} */ (inputs.mode)];
  if (!mode) {
    log.error(`The input "mode" is check, fix-files or deployment, not "${inputs.mode}".`);
    return 1;
  }
  if (!inputs.bridgeUrl || !inputs.bridgeSecret) {
    log.notice(
      'No bridge address or secret is available to this run, so nothing was sent. A pull request from a fork gets no secrets.',
    );
    deps.setOutput('passes', 'true');
    deps.setOutput('outcome', 'not_checked');
    return 0;
  }
  if (mode === check) return mode(deps);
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
  };
}
