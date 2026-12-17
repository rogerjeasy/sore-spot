// @ts-check
/**
 * Backfill's hits from history. Once the preflight has said which keys Sore Spot knows, and
 * their files have been sent, the commits of the last `history-days` days that changed those
 * files are sent as past hits, so "times hit" is not zero on day one.
 *
 * Left out: the fix commits themselves (those naming a known key), merge commits, and commits
 * changing more than MAX_FILES_PER_COMMIT files. Per commit only its id, its time, a hash of its
 * author keyed with the pairing secret, and which of the known files it changed are sent:
 * never a name, an email or a message. The log and the job summary say counts only.
 */
import { createHmac } from 'node:crypto';
import { BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { idOf, MAX_FILES_PER_COMMIT } from './history.mjs';
import { keysIn, refsIn } from './keys.mjs';
import { sendWithRetry } from './retry.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */
/** @typedef {import('./history.mjs').Item} Item */

/** Sore Spot takes at most this many commits a request, and this many files a commit. */
export const CHANGES_PER_REQUEST = 500;
export const PATHS_PER_CHANGE = 50;
export const DEFAULT_HISTORY_DAYS = 400;
export const MAX_HISTORY_DAYS = 1000;
const DAY_MS = 86_400_000;

/**
 * The input history-days: whole days, at most MAX_HISTORY_DAYS. 0 counts no past hits.
 * @param {string} text
 */
export function historyDays(text) {
  if (text.trim() === '') return DEFAULT_HISTORY_DAYS;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < 0) return DEFAULT_HISTORY_DAYS;
  return Math.min(value, MAX_HISTORY_DAYS);
}

/**
 * @typedef {object} TimedCommit
 * @property {string} sha
 * @property {number} time Seconds since 1970, as git prints %ct.
 * @property {string} author The author's email, as git prints %aE (after .mailmap).
 * @property {string} message
 * @property {string[]} paths
 */

const RECORD = '\x1e';
const FIELD = '\x1f';
const FILES = '\x1d';

/**
 * The `git log` of every commit since a time, merges left out, with its time, author and files.
 * @param {string} since An ISO 8601 time.
 * @param {number} maxCommits
 */
export const hitLogArgs = (since, maxCommits) => [
  'log',
  `--since=${since}`,
  `--max-count=${maxCommits}`,
  '--no-merges',
  '--name-only',
  `--format=${RECORD}%H${FIELD}%ct${FIELD}%aE${FIELD}%B${FILES}`,
];

/**
 * @param {string} output
 * @returns {TimedCommit[]}
 */
export function parseHitLog(output) {
  return output
    .split(RECORD)
    .slice(1)
    .map((record) => {
      const [sha = '', time = '', author = '', rest = ''] = record.split(FIELD);
      const [message = '', files = ''] = rest.split(FILES);
      const paths = files
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      return { sha: sha.trim(), time: Number(time), author: author.trim(), message, paths };
    });
}

/**
 * An author, as an HMAC keyed with the pairing secret the workflow already holds: the same
 * person is one hash in this repository, and the email never leaves the run. A repository's
 * name is public, so a hash salted only with it would let anyone test a guessed email against
 * it; without the secret, nobody can.
 * @param {string} secret
 * @param {string} repository
 * @param {string} author
 */
export const authorHash = (secret, repository, author) =>
  createHmac('sha256', secret)
    .update(`${repository.trim().toLowerCase()}:${author.trim().toLowerCase()}`)
    .digest('hex');

/**
 * The past commits that changed a known fix's files, as Sore Spot takes them.
 * @param {ReadonlyArray<TimedCommit>} commits
 * @param {{ items: ReadonlyArray<Item>; repository: string; secret: string; extra?: RegExp }} known
 */
export function pastChanges(commits, { items, repository, secret, extra }) {
  const files = new Set(items.flatMap((item) => item.paths));
  const ids = new Set(items.map(idOf));
  const changes = [];
  for (const commit of commits) {
    if (!commit.sha || !Number.isFinite(commit.time) || commit.paths.length > MAX_FILES_PER_COMMIT)
      continue;
    const named = [...keysIn([commit.message]), ...refsIn(commit.message, extra)];
    // A fix's own commit is where its files came from: it is not a hit.
    if (named.some((id) => ids.has(id))) continue;
    const paths = [...new Set(commit.paths.filter((path) => files.has(path)))];
    if (paths.length === 0) continue;
    changes.push({
      sha: commit.sha.toLowerCase(),
      at: new Date(commit.time * 1000).toISOString(),
      author: authorHash(secret, repository, commit.author),
      paths: paths.slice(0, PATHS_PER_CHANGE),
    });
  }
  return changes;
}

/**
 * The requests to send: at most CHANGES_PER_REQUEST commits each.
 * @param {string} repository
 * @param {ReturnType<typeof pastChanges>} changes
 */
export function hitBatches(repository, changes) {
  const requests = [];
  for (let start = 0; start < changes.length; start += CHANGES_PER_REQUEST)
    requests.push({
      kind: 'backfill_hits',
      repository,
      changes: changes.slice(start, start + CHANGES_PER_REQUEST),
    });
  return requests;
}

/**
 * "Counted 36 past changes to the files of 6 known fixes since 2025-11-12."
 * @param {number} changes
 * @param {number} fixes
 * @param {string} since
 */
export const countedLine = (changes, fixes, since) =>
  `Counted ${changes} past ${changes === 1 ? 'change' : 'changes'} to the files of ${fixes} known ${fixes === 1 ? 'fix' : 'fixes'} since ${since}.`;

/**
 * @typedef {object} HitTotals
 * @property {number} hits
 * @property {number} already
 */

/**
 * @param {HitTotals} totals
 * @param {number} requests
 */
const hitsLine = (totals, requests) =>
  `Sore Spot recorded ${totals.hits} new hits in ${requests} ${requests === 1 ? 'request' : 'requests'}; ${totals.already} were already counted by an earlier run.`;

/** A Sore Spot from before hits from history refuses the kind, in these words. */
const isUnknownKind = (/** @type {unknown} */ error) =>
  error instanceof BridgeRefused && /accepts a ping/.test(error.message);

/**
 * Sends every batch; stops at the first Sore Spot refuses or cannot hear.
 * @param {Deps} deps
 * @param {ReturnType<typeof hitBatches>} requests
 * @returns {Promise<{ lines: string[]; failed: boolean }>}
 */
async function sendHits(deps, requests) {
  /** @type {HitTotals} */
  const totals = { hits: 0, already: 0 };
  for (const [index, request] of requests.entries()) {
    try {
      /** @type {import('./types').BackfillHitsReply} */
      const reply = await sendWithRetry(deps, request);
      totals.hits += reply.hits ?? 0;
      totals.already += reply.already ?? 0;
    } catch (error) {
      if (isUnknownKind(error))
        return { lines: ['This Sore Spot does not count past hits yet.'], failed: false };
      if (!(error instanceof BridgeUnreachable || error instanceof BridgeRefused)) throw error;
      const said = `${error.message} Past hits stopped at request ${index + 1} of ${requests.length}; the ones before it were taken.`;
      return { lines: [hitsLine(totals, index), said], failed: true };
    }
  }
  return { lines: [hitsLine(totals, requests.length)], failed: false };
}

/**
 * Reads the history again for the known fixes' files, and sends the commits that changed them.
 * @param {Deps} deps
 * @param {{ repository: string; items: ReadonlyArray<Item>; extra?: RegExp }} known
 * @returns {Promise<{ lines: string[]; failed: boolean }>} What to say, in counts.
 */
export async function sendPastHits(deps, known) {
  const days = deps.inputs.historyDays;
  if (days === 0) return { lines: [], failed: false };
  const since = new Date(deps.now() - days * DAY_MS).toISOString();
  const commits = parseHitLog(deps.git(hitLogArgs(since, deps.inputs.maxCommits)));
  const changes = pastChanges(commits, { ...known, secret: deps.inputs.bridgeSecret });
  const counted = countedLine(changes.length, known.items.length, since.slice(0, 10));
  deps.log.info(counted);
  if (changes.length === 0) return { lines: [counted], failed: false };
  const sent = await sendHits(deps, hitBatches(known.repository, changes));
  for (const line of sent.lines) (sent.failed ? deps.log.error : deps.log.info)(line);
  return { lines: [counted, ...sent.lines], failed: sent.failed };
}
