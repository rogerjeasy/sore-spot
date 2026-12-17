// @ts-check
/**
 * Mode "backfill": the places of past incidents, from the repository's own history, on day
 * one. It reads `git log` in a checkout with full history, takes the Jira keys (and, if asked,
 * another tracker's ids) each commit message names, and groups the files those commits changed
 * by key. Files no longer in the repository, lock files and vendored code are left out. Sore
 * Spot proposes them to the sore spots it knows, for each incident's owner to approve, and
 * ignores keys it does not know. Run it by hand, with workflow_dispatch.
 */
import { BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { knownRepository, repositoryLabel } from './context.mjs';
import {
  DEFAULT_IGNORE,
  groupCommits,
  idOf,
  ignoreTest,
  logArgs,
  MAX_FILES_PER_COMMIT,
  MAX_KEYS_PER_COMMIT,
  parseLog,
  toItem,
} from './history.mjs';
import { extraKeyPattern } from './keys.mjs';
import { knownItems, knownLine } from './preflight.mjs';
import { sendWithRetry } from './retry.mjs';

export { ATTEMPTS, sendWithRetry } from './retry.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */
/** @typedef {import('./history.mjs').Item} Item */

/** Sore Spot takes at most this many keys a request. */
export const ITEMS_PER_REQUEST = 25;
/**
 * The requests to send: at most ITEMS_PER_REQUEST keys each.
 * @param {string} repository
 * @param {ReadonlyArray<Item>} items
 */
export function batches(repository, items) {
  const requests = [];
  for (let start = 0; start < items.length; start += ITEMS_PER_REQUEST)
    requests.push({
      kind: 'backfill',
      repository,
      items: items.slice(start, start + ITEMS_PER_REQUEST),
    });
  return requests;
}

/**
 * The files still in the repository, so a deleted or renamed-away file is never proposed.
 * @param {Deps} deps
 */
const trackedFiles = (deps) => new Set(deps.git(['ls-files', '-z']).split('\0').filter(Boolean));

/**
 * @param {Deps} deps
 * @returns {string | undefined} Why the history cannot be read, in plain words.
 */
function historyProblem(deps) {
  try {
    if (deps.git(['rev-parse', '--is-shallow-repository']).trim() === 'true')
      return 'The checkout has only part of the history. Check out with fetch-depth: 0 (actions/checkout) and run again.';
    return undefined;
  } catch {
    return 'No git repository was found. Check out the repository first, with actions/checkout and fetch-depth: 0.';
  }
}

/**
 * The table for the log and the job summary: one row a key, most commits first.
 * @param {ReadonlyArray<Item>} items
 */
export function itemTable(items) {
  const shown = [...items].sort((a, b) => b.commits - a.commits).slice(0, 50);
  const rows = shown.map(
    (item) =>
      `| ${idOf(item)} | ${item.commits} | ${item.paths.length} | ${item.paths.slice(0, 3).join(', ')}${item.paths.length > 3 ? ', …' : ''} |`,
  );
  const more = items.length > shown.length ? [`And ${items.length - shown.length} more keys.`] : [];
  return [
    '| Key | Commits | Files | Most changed |',
    '| --- | ---: | ---: | --- |',
    ...rows,
    ...more,
  ];
}

/**
 * @typedef {object} Totals
 * @property {number} keysSeen
 * @property {number} matched
 * @property {number} filesProposed
 * @property {number} ignored
 */

/**
 * @param {Totals} totals
 * @param {import('./types').BackfillReply} reply
 * @returns {Totals}
 */
const add = (totals, reply) => ({
  keysSeen: totals.keysSeen + (reply.keysSeen ?? 0),
  matched: totals.matched + (reply.matched ?? 0),
  filesProposed: totals.filesProposed + (reply.filesProposed ?? 0),
  ignored: totals.ignored + (reply.ignored ?? 0),
});

/**
 * @param {Totals} totals
 * @param {number} requests
 */
export const totalsLine = (totals, requests) =>
  `Sore Spot: ${totals.keysSeen} keys sent in ${requests} ${requests === 1 ? 'request' : 'requests'}. ${totals.matched} named a sore spot Sore Spot knows, and ${totals.filesProposed} files were proposed to their owners to approve. ${totals.ignored} were not known to Sore Spot and were ignored.`;

/**
 * Sends every batch, and stops at the first one Sore Spot refuses or cannot hear.
 * @param {Deps} deps
 * @param {ReturnType<typeof batches>} requests
 */
async function sendAll(deps, requests) {
  /** @type {Totals} */
  let totals = { keysSeen: 0, matched: 0, filesProposed: 0, ignored: 0 };
  for (const [index, request] of requests.entries()) {
    try {
      totals = add(totals, await sendWithRetry(deps, request));
    } catch (error) {
      if (!(error instanceof BridgeUnreachable || error instanceof BridgeRefused)) throw error;
      const detail = error instanceof BridgeUnreachable && error.detail ? ` (${error.detail})` : '';
      deps.log.error(
        `${error.message}${detail} Stopped at request ${index + 1} of ${requests.length}; the ones before it were taken.`,
      );
      return { totals, sent: index, failed: true };
    }
  }
  return { totals, sent: requests.length, failed: false };
}

/**
 * @param {Deps} deps
 * @returns {Promise<number>}
 */
export async function backfill(deps) {
  const { inputs, log } = deps;
  const problem = historyProblem(deps);
  if (problem) {
    log.error(problem);
    return 1;
  }
  /** @type {RegExp | undefined} */
  let extra;
  try {
    extra = extraKeyPattern(inputs.extraKeyPattern);
  } catch (error) {
    log.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
  const tracked = trackedFiles(deps);
  const noise = ignoreTest([...DEFAULT_IGNORE, ...inputs.ignore]);
  const commits = parseLog(deps.git(logArgs(inputs.since, inputs.maxCommits)));
  const keep = (/** @type {string} */ path) => tracked.has(path) && !noise(path);
  const { groups, skipped } = groupCommits(commits, { keep, extra });
  const items = groups.map(toItem).sort((a, b) => idOf(a).localeCompare(idOf(b)));
  const repository = knownRepository(deps);
  const read = `Read ${commits.length} commits since ${inputs.since} in ${repositoryLabel(deps)}: ${items.length} keys name files still in the repository.${skipped ? ` ${skipped} commits naming more than ${MAX_KEYS_PER_COMMIT} keys or changing more than ${MAX_FILES_PER_COMMIT} files were left out.` : ''}`;
  const table = itemTable(items);
  for (const line of [read, ...table]) log.info(line);
  /** @param {string[]} lines */
  const sumUp = (lines) =>
    deps.summary(['### Sore Spot: past commits', read, ...lines, '', ...table].join('\n'));
  if (inputs.dryRun || items.length === 0) {
    const why = inputs.dryRun
      ? 'Dry run: the keys were not checked against Sore Spot, and nothing was sent.'
      : 'Nothing to send.';
    log.notice(why);
    sumUp([why]);
    return 0;
  }
  return sendKnown(deps, { repository, items, sumUp });
}

/**
 * The preflight, then the files of the keys Sore Spot knows.
 * @param {Deps} deps
 * @param {{ repository: string; items: Item[]; sumUp: (lines: string[]) => void }} run
 * @returns {Promise<number>}
 */
async function sendKnown(deps, { repository, items, sumUp }) {
  /** @type {import('./preflight.mjs').Known} */
  let known;
  try {
    known = await knownItems(deps, repository, items);
  } catch (error) {
    if (!(error instanceof BridgeUnreachable || error instanceof BridgeRefused)) throw error;
    const detail = error instanceof BridgeUnreachable && error.detail ? ` (${error.detail})` : '';
    const said = `${error.message}${detail} The keys could not be checked, so nothing was sent.`;
    deps.log.error(said);
    sumUp([said]);
    return 1;
  }
  const knownSaid = knownLine(known, items.length);
  deps.log.info(knownSaid);
  if (known.items.length === 0) {
    sumUp([knownSaid, 'Nothing to send.']);
    return 0;
  }
  const requests = batches(repository, known.items);
  const { totals, sent, failed } = await sendAll(deps, requests);
  const said = totalsLine(totals, sent);
  deps.log.info(said);
  sumUp([knownSaid, said]);
  return failed ? 1 : 0;
}
