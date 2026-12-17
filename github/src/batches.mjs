// @ts-check
/**
 * A large pull request, checked whole. Sore Spot reads at most MAX_PATHS paths a check, so the
 * paths go in batches of that size and the replies are put back together: every card, and the
 * worst result wins. Cutting the list instead would let a sore spot at path 600 pass unseen.
 * The same rule as src/shared/bridge/batches.ts, which the Bitbucket app uses; a test holds the
 * two together.
 */

/** @typedef {import('./types').CheckReply} CheckReply */
/** @typedef {import('./types').BridgeCard} BridgeCard */

/** Sore Spot reads at most this many paths, and this many renames, in one check. */
export const MAX_PATHS = 500;

/**
 * @template T
 * @param {ReadonlyArray<T>} items
 * @returns {T[][]}
 */
export function chunks(items) {
  /** @type {T[][]} */
  const pieces = [];
  for (let start = 0; start < items.length; start += MAX_PATHS)
    pieces.push(items.slice(start, start + MAX_PATHS));
  return pieces.length ? pieces : [[]];
}

/**
 * Paths and renames, a batch each request; every rename is sent once, with some batch.
 * @param {ReadonlyArray<string>} paths
 * @param {ReadonlyArray<{ from: string; to: string }>} [renames]
 */
export function pathBatches(paths, renames = []) {
  const pathPieces = chunks(paths);
  const renamePieces = chunks(renames);
  const count = Math.max(pathPieces.length, renamePieces.length);
  return Array.from({ length: count }, (_, index) => ({
    paths: pathPieces[index] ?? [],
    renames: renamePieces[index] ?? [],
  }));
}

/** From least to most held: the result of the whole change is its batches' worst. */
const RANK = { nothing: 0, note: 1, cure: 2, answer_needed: 4, waiting: 5, hands_off: 6 };
const UNKNOWN_HELD = 7;

/** @param {CheckReply} reply */
function rankOf(reply) {
  const rank =
    RANK[/** @type {keyof typeof RANK} */ (reply.outcome)] ??
    (reply.passes ? RANK.note : UNKNOWN_HELD);
  // Waiting only for a confirmation is a little less held than an answer still needed.
  return /waiting for a person to confirm/.test(reply.summary) ? rank - 1 : rank;
}

const MATCHED = /^Matched: (.+?)\.?$/;

/**
 * One sore spot met in two batches: one card, with every place it matched.
 * @param {BridgeCard} card
 * @param {BridgeCard} again
 * @returns {BridgeCard}
 */
function mergeCard(card, again) {
  /** @param {string[]} lines */
  const matched = (lines) => lines.map((line) => MATCHED.exec(line)?.[1]).find(Boolean);
  const first = matched(card.lines);
  const second = matched(again.lines);
  if (!first || !second || first === second) return card;
  const lines = card.lines.map((line) =>
    MATCHED.test(line) ? `Matched: ${first} · ${second}.` : line,
  );
  return { ...card, lines };
}

/** @param {ReadonlyArray<CheckReply>} replies */
function mergeCards(replies) {
  /** @type {Map<string, BridgeCard>} */
  const byId = new Map();
  for (const card of replies.flatMap((reply) => reply.cards)) {
    const seen = byId.get(card.soreSpotId);
    byId.set(card.soreSpotId, seen ? mergeCard(seen, card) : card);
  }
  return [...byId.values()];
}

/**
 * The replies to a change's batches, as one: every card, and the worst result.
 * @param {ReadonlyArray<CheckReply>} replies
 * @returns {CheckReply}
 */
export function combineCheckReplies(replies) {
  const [single] = replies;
  if (!single) throw new Error('No reply to combine.');
  if (replies.length === 1) return single;
  const worst = replies.reduce((held, reply) => (rankOf(reply) > rankOf(held) ? reply : held));
  const cards = mergeCards(replies);
  return {
    ...worst,
    passes: replies.every((reply) => reply.passes),
    // "touches 1 sore spot" counted one batch: the whole change touches them all.
    summary: worst.summary.replace(
      /touches \d+ sore spots?/,
      `touches ${cards.length} ${cards.length === 1 ? 'sore spot' : 'sore spots'}`,
    ),
    cards,
    workItemKey: replies.find((reply) => reply.workItemKey)?.workItemKey,
    workItemLink: replies.find((reply) => reply.workItemLink)?.workItemLink,
  };
}
