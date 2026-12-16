// @ts-check
/**
 * Backfill's preflight. A long history names thousands of keys, and Sore Spot knows a few:
 * first only the keys and ids go, in large batches, and Sore Spot says which name a sore spot
 * this pairing may speak of. Files go only for those. Which keys Sore Spot knows stays in this
 * run: the log and the job summary, which may be public, get counts only.
 */
import { BridgeRefused } from './bridge.mjs';
import { idOf } from './history.mjs';
import { sendWithRetry } from './retry.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */
/** @typedef {import('./history.mjs').Item} Item */

/** Sore Spot takes at most this many keys and ids a preflight request. */
export const IDS_PER_PREFLIGHT = 2000;

/**
 * The preflight requests: every key and id, at most IDS_PER_PREFLIGHT each.
 * @param {string} repository
 * @param {ReadonlyArray<Item>} items
 */
export function preflightBatches(repository, items) {
  const requests = [];
  for (let start = 0; start < items.length; start += IDS_PER_PREFLIGHT) {
    const batch = items.slice(start, start + IDS_PER_PREFLIGHT);
    requests.push({
      kind: 'backfill_keys',
      repository,
      keys: batch.flatMap((item) => (item.key ? [item.key] : [])),
      refs: batch.flatMap((item) => (!item.key && item.ref ? [item.ref] : [])),
    });
  }
  return requests;
}

/**
 * A Sore Spot from before the preflight refuses its kind, in these words. Then every key is
 * sent, as before.
 * @param {unknown} error
 */
const isUnknownKind = (error) =>
  error instanceof BridgeRefused && /accepts a ping/.test(error.message);

/**
 * @typedef {object} Known
 * @property {Item[]} items The items Sore Spot knows, in their order.
 * @property {boolean} checked False when Sore Spot could not be asked first (an older version).
 */

/**
 * Asks which items Sore Spot knows. A refusal, or a Sore Spot that cannot be reached, is
 * thrown, as for any request; an older Sore Spot gets every item.
 * @param {Deps} deps
 * @param {string} repository
 * @param {ReadonlyArray<Item>} items
 * @returns {Promise<Known>}
 */
export async function knownItems(deps, repository, items) {
  /** @type {Set<string>} */
  const known = new Set();
  for (const request of preflightBatches(repository, items)) {
    /** @type {import('./types').BackfillKeysReply} */
    let reply;
    try {
      reply = await sendWithRetry(deps, request);
    } catch (error) {
      if (!isUnknownKind(error)) throw error;
      deps.log.notice('This Sore Spot cannot check keys first: every key is sent.');
      return { items: [...items], checked: false };
    }
    for (const key of reply.keys ?? []) known.add(key);
    for (const ref of reply.refs ?? []) known.add(ref);
  }
  return { items: items.filter((item) => known.has(idOf(item))), checked: true };
}

/**
 * The line the log and the job summary give.
 * @param {Known} known
 * @param {number} asked
 */
export const knownLine = (known, asked) =>
  known.checked
    ? `${known.items.length} of ${asked} keys are known to Sore Spot: files are sent for those only.`
    : `Sore Spot could not check the keys first, so files are sent for all ${asked}.`;
