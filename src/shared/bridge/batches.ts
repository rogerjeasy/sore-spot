/**
 * A large pull request, checked whole. The bridge reads at most MAX_PATHS paths a check, so a
 * companion sends a change's paths in batches of that size and puts the replies back together:
 * every card, and the worst result wins. Cutting the list instead would let a sore spot at path
 * 600 pass unseen. The GitHub Action does the same in github/src/batches.mjs; a test holds the
 * two together.
 */
import type { BridgeCard, BridgeCheckReply, BridgeRename } from './protocol';

/** The bridge reads at most this many paths, and this many renames, in one check. */
export const MAX_PATHS = 500;

/** Splits a list into pieces of at most MAX_PATHS. */
export function chunks<T>(items: readonly T[]): T[][] {
  const pieces: T[][] = [];
  for (let start = 0; start < items.length; start += MAX_PATHS)
    pieces.push(items.slice(start, start + MAX_PATHS));
  return pieces.length ? pieces : [[]];
}

/** Paths and renames, a batch each request; every rename is sent once, with some batch. */
export function pathBatches(
  paths: readonly string[],
  renames: readonly BridgeRename[] = [],
): Array<{ paths: string[]; renames: BridgeRename[] }> {
  const pathPieces = chunks(paths);
  const renamePieces = chunks(renames);
  const count = Math.max(pathPieces.length, renamePieces.length);
  return Array.from({ length: count }, (_, index) => ({
    paths: pathPieces[index] ?? [],
    renames: renamePieces[index] ?? [],
  }));
}

/** From least to most held: the result of the whole change is its batches' worst. */
const RANK: Record<string, number> = {
  nothing: 0,
  note: 1,
  cure: 2,
  answer_needed: 4,
  waiting: 5,
  hands_off: 6,
};
const UNKNOWN_HELD = 7;

function rankOf(reply: BridgeCheckReply): number {
  const rank = RANK[reply.outcome] ?? (reply.passes ? RANK.note! : UNKNOWN_HELD);
  // Waiting only for a confirmation is a little less held than an answer still needed.
  return /waiting for a person to confirm/.test(reply.summary) ? rank - 1 : rank;
}

const MATCHED = /^Matched: (.+?)\.?$/;

/** One sore spot met in two batches: one card, with every place it matched. */
function mergeCard(card: BridgeCard, again: BridgeCard): BridgeCard {
  const matched = (lines: string[]) => lines.map((line) => MATCHED.exec(line)?.[1]).find(Boolean);
  const first = matched(card.lines);
  const second = matched(again.lines);
  if (!first || !second || first === second) return card;
  const lines = card.lines.map((line) =>
    MATCHED.test(line) ? `Matched: ${first} · ${second}.` : line,
  );
  return { ...card, lines };
}

function mergeCards(replies: readonly BridgeCheckReply[]): BridgeCard[] {
  const byId = new Map<string, BridgeCard>();
  for (const card of replies.flatMap((reply) => reply.cards)) {
    const seen = byId.get(card.soreSpotId);
    byId.set(card.soreSpotId, seen ? mergeCard(seen, card) : card);
  }
  return [...byId.values()];
}

/** The replies to a change's batches, as one: every card, and the worst result. */
export function combineCheckReplies(replies: readonly BridgeCheckReply[]): BridgeCheckReply {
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
