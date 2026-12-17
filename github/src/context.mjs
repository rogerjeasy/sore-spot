// @ts-check
/**
 * Where the action runs: its inputs, GitHub's own variables, and the ways it speaks back to
 * the workflow (annotations, outputs, the job summary). Read from the environment only.
 */
import { appendFileSync } from 'node:fs';
import { keysInput } from './keys.mjs';
import { historyDays } from './pastHits.mjs';

/** @typedef {Record<string, string | undefined>} Env */

/**
 * GitHub passes an input named "bridge-url" as INPUT_BRIDGE-URL.
 * @param {Env} env
 * @param {string} name
 */
const input = (env, name) => (env[`INPUT_${name.toUpperCase()}`] ?? '').trim();

/**
 * A whole number above zero, else the default.
 * @param {string} text
 * @param {number} fallback
 */
const positive = (text, fallback) => {
  const value = Number(text);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
};

/** The longest a check waits for a person to confirm, in minutes. */
export const MAX_WAIT_MINUTES = 30;

/**
 * Whole minutes from 0 to MAX_WAIT_MINUTES: anything else is 0, and more is the most.
 * @param {string} text
 */
const waitMinutes = (text) => {
  const value = Number(text);
  return Number.isSafeInteger(value) && value > 0 ? Math.min(value, MAX_WAIT_MINUTES) : 0;
};

/**
 * One item a line, or separated by commas.
 * @param {string} text
 */
const listInput = (text) =>
  text
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);

/** @param {Env} env */
export function readInputs(env) {
  const rollbackOf = Number(input(env, 'rollback-of-run'));
  return {
    bridgeUrl: input(env, 'bridge-url'),
    bridgeSecret: input(env, 'bridge-secret'),
    mode: input(env, 'mode') || 'check',
    environment: input(env, 'environment') || 'production',
    environmentType: input(env, 'environment-type'),
    state: input(env, 'state') || 'successful',
    keys: keysInput(input(env, 'keys')),
    rollbackOf: Number.isSafeInteger(rollbackOf) && rollbackOf > 0 ? rollbackOf : undefined,
    token: input(env, 'github-token'),
    /** The name Sore Spot knows this repository by, for a fork or a mirror. */
    repository: input(env, 'repository'),
    /** When Sore Spot cannot be reached, pass the check instead of failing it. Off by default. */
    failOpen: input(env, 'fail-open').toLowerCase() === 'true',
    /** For check: minutes to wait for a person to confirm an answer in Jira. 0: no wait. */
    waitForConfirmation: waitMinutes(input(env, 'wait-for-confirmation')),
    /** For backfill: how far back to read, as git reads it. */
    since: input(env, 'since') || '3 years ago',
    /** For backfill: at most this many commits. */
    maxCommits: positive(input(env, 'max-commits'), 5000),
    /** For backfill: more files to leave out, as globs, beyond lock files and vendored code. */
    ignore: listInput(input(env, 'ignore')),
    /** For backfill: another tracker's ids in commits, such as "Bug: (T\\d+)". */
    extraKeyPattern: input(env, 'extra-key-pattern'),
    /** For backfill: count past hits on the known fixes' files over this many days. 0: none. */
    historyDays: historyDays(input(env, 'history-days')),
    /** For backfill: say what would be sent, and send nothing. */
    dryRun: input(env, 'dry-run').toLowerCase() === 'true',
  };
}

/** @typedef {ReturnType<typeof readInputs>} Inputs */

/**
 * @param {Env} env
 * @returns {import('./types').RunContext}
 */
export function readRun(env) {
  const runNumber = Number(env.GITHUB_RUN_NUMBER);
  return {
    repository: env.GITHUB_REPOSITORY ?? '',
    sha: env.GITHUB_SHA ?? '',
    serverUrl: env.GITHUB_SERVER_URL ?? 'https://github.com',
    workflow: env.GITHUB_WORKFLOW ?? 'workflow',
    runId: Number(env.GITHUB_RUN_ID),
    runNumber: Number.isSafeInteger(runNumber) && runNumber > 0 ? runNumber : undefined,
  };
}

/**
 * A workflow command's data: GitHub reads "%", CR and LF as escapes.
 * @param {string} text
 */
const escape = (text) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

/**
 * How the action speaks to the workflow's log: annotations show on the run's page.
 * @param {(line: string) => void} [write]
 */
export const logger = (write = (line) => console.log(line)) => ({
  /** @param {string} text */
  info: (text) => write(text),
  /** @param {string} text */
  notice: (text) => write(`::notice::${escape(text)}`),
  /** @param {string} text */
  warning: (text) => write(`::warning::${escape(text)}`),
  /** @param {string} text */
  error: (text) => write(`::error::${escape(text)}`),
});

/** @typedef {ReturnType<typeof logger>} Log */

/**
 * Outputs and the job summary go to files GitHub names in the environment.
 * @param {Env} env
 */
export const workflowFiles = (env) => ({
  /**
   * @param {string} name
   * @param {string} value
   */
  setOutput(name, value) {
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
  },
  /** @param {string} markdown */
  summary(markdown) {
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  },
});

/**
 * The repository every request names: the `repository` input, else the one the workflow runs
 * in. GitHub is always asked about the one the workflow runs in.
 * @param {{ inputs: Inputs; run: import('./types').RunContext }} deps
 */
export const knownRepository = ({ inputs, run }) => inputs.repository || run.repository;

/**
 * The repository as a person should read it: the run's own, and the name Sore Spot knows it by
 * when a fork or a mirror gives another, so a log never reads as the original's.
 * @param {{ inputs: { repository?: string }; run: { repository: string } }} deps
 */
export const repositoryLabel = ({ inputs, run }) =>
  inputs.repository && inputs.repository !== run.repository
    ? `${run.repository} (known to Sore Spot as ${inputs.repository})`
    : run.repository;
