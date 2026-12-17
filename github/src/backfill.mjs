// @ts-check
/**
 * Mode "backfill": the places of past incidents, from the repository's own history, on day
 * one. It reads `git log` in a checkout with full history, takes the Jira keys (and, if asked,
 * another tracker's ids) each commit message names, and groups the files those commits changed
 * by key. Files no longer in the repository, vendored code and the files the whole repository
 * shares (fixFileRules.mjs) are left out; an umbrella task proposes nothing, and a key at most
 * the ten files it changed most. Sore Spot proposes them to the sore spots it knows, for each
 * incident's owner to approve, and ignores keys it does not know. Run it by hand, with
 * workflow_dispatch.
 */
import { BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { knownRepository, repositoryLabel } from './context.mjs';
import {
  DEFAULT_IGNORE,
  groupCommits,
  idOf,
  ignoreTest,
  isUmbrella,
  logArgs,
  MAX_FILES_PER_COMMIT,
  MAX_KEYS_PER_COMMIT,
  parseLog,
  toItem,
  toSent,
} from './history.mjs';
import { isRepositoryWide } from './fixFileRules.mjs';
import { extraKeyPattern } from './keys.mjs';
import { knownItems, knownLine } from './preflight.mjs';
import { sendPastHits } from './pastHits.mjs';
import { itemTable, leftOutLine, sentLine, summaryOf, umbrellaLines } from './backfillSummary.mjs';
import { sendWithRetry } from './retry.mjs';

export { ATTEMPTS, sendWithRetry } from './retry.mjs';
export { itemTable } from './backfillSummary.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */
/** @typedef {import('./history.mjs').Item} Item */
/** @typedef {(lines: string[], first?: string) => void} SumUp */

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
      items: items.slice(start, start + ITEMS_PER_REQUEST).map(toSent),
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
 * What an unreachable Sore Spot said more, in brackets; nothing for a refusal.
 * @param {Error} error
 */
const detailOf = (error) =>
  error instanceof BridgeUnreachable && error.detail ? ` (${error.detail})` : '';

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
      deps.log.error(
        `${error.message}${detailOf(error)} Stopped at request ${index + 1} of ${requests.length}; the ones before it were taken.`,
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
  const keep = (/** @type {string} */ path) =>
    tracked.has(path) && !noise(path) && !isRepositoryWide(path);
  const { groups, skipped } = groupCommits(commits, { keep, extra });
  const umbrellas = groups.filter(isUmbrella);
  const items = groups
    .filter((group) => !isUmbrella(group))
    .map(toItem)
    .sort((a, b) => idOf(a).localeCompare(idOf(b)));
  const repository = knownRepository(deps);
  const read = `Read ${commits.length} commits since ${inputs.since} in ${repositoryLabel(deps)}: ${items.length} keys name files still in the repository.${skipped ? ` ${skipped} commits naming more than ${MAX_KEYS_PER_COMMIT} keys or changing more than ${MAX_FILES_PER_COMMIT} files were left out.` : ''}`;
  const notes = [...umbrellaLines(umbrellas), leftOutLine(items)].filter(Boolean);
  const table = itemTable(items);
  for (const line of [read, ...notes, ...table]) log.info(line);
  /** @type {SumUp} */
  const sumUp = (lines, first) =>
    deps.summary(summaryOf({ first, read: [read, ...notes], lines, table, keys: items.length }));
  if (inputs.dryRun || items.length === 0) {
    const why = inputs.dryRun
      ? 'Dry run: the keys were not checked against Sore Spot, and nothing was sent.'
      : 'Nothing to send.';
    log.notice(why);
    sumUp([why]);
    return 0;
  }
  return sendKnown(deps, { repository, items, sumUp, extra });
}

/** What past hits say when none are counted. */
const NO_HITS = Promise.resolve({ lines: /** @type {string[]} */ ([]), failed: false });

/**
 * The preflight, then the files of the keys Sore Spot knows, then the past commits that hit
 * those files.
 * @param {Deps} deps
 * @param {{ repository: string; items: Item[]; sumUp: SumUp; extra?: RegExp }} run
 * @returns {Promise<number>}
 */
async function sendKnown(deps, { repository, items, sumUp, extra }) {
  /** @type {import('./preflight.mjs').Known} */
  let known;
  try {
    known = await knownItems(deps, repository, items);
  } catch (error) {
    if (!(error instanceof BridgeUnreachable || error instanceof BridgeRefused)) throw error;
    const said = `${error.message}${detailOf(error)} The keys could not be checked, so nothing was sent.`;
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
  const sentSaid = sentLine(requests.slice(0, sent).flatMap((request) => request.items));
  for (const line of [sentSaid, said]) deps.log.info(line);
  // Past hits only when every file went, and Sore Spot said which keys it knows.
  const hits = await (failed || !known.checked
    ? NO_HITS
    : sendPastHits(deps, { repository, items: known.items, extra }));
  // Which keys were sent stays out: the summary may be public (see preflight.mjs).
  sumUp([knownSaid, said, ...hits.lines], sent > 0 ? `**${sentSaid}**` : undefined);
  return failed || hits.failed ? 1 : 0;
}
