// @ts-check
/**
 * The pull request comment: one per pull request, found again by a hidden marker, rewritten
 * on every check. Plain markdown. Every word that came from Jira is shown as text, never as
 * markup, a link or a mention. In order: one line with the result, why, and the work item in
 * Jira; how to answer when an answer is needed; then one collapsed block a sore spot.
 */
import { createHash } from 'node:crypto';
import { cardBlock, isShownInFull, withheldWhy } from './cards.mjs';
import { plain } from './plain.mjs';

export { plain } from './plain.mjs';

export const MARKER = '<!-- sore-spot-check -->';

/**
 * Which sore spots the comment shows in full, kept in the comment itself as short hashes of
 * their ids, so the next check can tell when a card narrows. GitHub keeps every edit of a
 * comment in its history, so a card that narrows (an incident restricted later, a repository
 * made public) is written as a new comment, and the old one, with its history, is deleted.
 */
const FULL = /<!-- sore-spot-full: ([0-9a-f,]*) -->/;

/** @param {string} id */
const shortHash = (id) => createHash('sha256').update(id).digest('hex').slice(0, 12);

/**
 * Written only where the comment holds a card. A comment with cards and no marker is read as
 * one from before the hashes were kept, so a card held back (a public repository, a restricted
 * incident) still needs the marker, empty; a comment with no card needs none.
 * @param {readonly import('./types').BridgeCard[]} cards
 * @returns {string[]}
 */
const fullMarker = (cards) =>
  cards.length
    ? [
        `<!-- sore-spot-full: ${cards
          .filter(isShownInFull)
          .map((card) => shortHash(card.soreSpotId))
          .join(',')} -->`,
      ]
    : [];

/**
 * The hashes a comment says it shows in full; undefined for a comment from before they were
 * kept.
 * @param {string} body
 * @returns {string[] | undefined}
 */
function shownInFull(body) {
  const found = FULL.exec(body);
  if (!found) return undefined;
  return (found[1] ?? '').split(',').filter(Boolean);
}

/**
 * Whether writing this body over that one would take a story back that GitHub's edit history
 * keeps: a sore spot the old comment showed in full is not shown in full any more. A comment
 * from before the hashes were kept, holding any card, is taken to have shown them.
 * @param {string} before
 * @param {string} after
 */
export function narrows(before, after) {
  const was = shownInFull(before);
  if (was === undefined) return before.includes('<details>');
  const now = new Set(shownInFull(after) ?? []);
  return was.some((hash) => !now.has(hash));
}

/**
 * @typedef {object} CommentContext
 * @property {string} repository
 * @property {string} sha
 * @property {number} fileCount
 * @property {{ minutes: number; ranOut?: boolean }} [wait] The check waits this long for a
 *   person to confirm in Jira; ranOut once it waited and nobody did.
 */

/**
 * The work item's link, only when it is plainly a Jira site's: https, on atlassian.net, and
 * rebuilt here from that site and the key, so nothing else rides along. Otherwise, no link.
 * @param {string | undefined} link
 * @param {string} key
 * @returns {string | undefined}
 */
export function jiraLink(link, key) {
  if (!link || !/^[A-Z][A-Z0-9_]{0,9}-[1-9]\d*$/.test(key)) return undefined;
  try {
    const url = new URL(link);
    const onJira = url.hostname.endsWith('.atlassian.net') && !url.port && !url.username;
    return url.protocol === 'https:' && onJira ? `${url.origin}/browse/${key}` : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Every sore spot that asks for an answer has one, and what is missing is a person's
 * confirmation in Jira: the one case the check can wait for.
 * @param {import('./types').CheckReply} reply
 */
export const awaitingConfirmation = (reply) =>
  reply.outcome === 'answer_needed' &&
  Boolean(reply.workItemKey) &&
  reply.cards.every((card) => !card.answerable || card.answer) &&
  reply.cards.some((card) => card.answer?.unconfirmed);

const RE_RUN = 're-run this job (Re-run jobs, on the check)';

/**
 * What happens after the answer: the check waits for a confirmation, or is re-run by hand.
 * @param {import('./types').CheckReply} reply
 * @param {CommentContext['wait']} wait
 */
function afterAnswer(reply, wait) {
  if (!wait?.minutes || !awaitingConfirmation(reply))
    return `Then ${RE_RUN}, and it checks again with the answer.`;
  const minutes = `${wait.minutes} ${wait.minutes === 1 ? 'minute' : 'minutes'}`;
  return wait.ranOut
    ? `This check waited ${minutes} and no person confirmed. Once one does, ${RE_RUN}.`
    : `This check waits up to ${minutes} for the confirmation, and passes by itself once a person gives it. After that, ${RE_RUN}.`;
}

/**
 * @param {import('./types').CheckReply} reply
 * @param {CommentContext['wait']} wait
 */
function howToAnswer(reply, wait) {
  if (!reply.workItemKey) {
    return [
      '#### What to do',
      'Name the Jira work item in the pull request title or branch, such as `FERN-22 Fix payouts`. Editing the title checks again.',
    ];
  }
  if (!reply.cards.some((card) => card.answerable)) return [];
  const key = plain(reply.workItemKey);
  const link = jiraLink(reply.workItemLink, reply.workItemKey);
  const where = link ? `[${key}](${link})` : key;
  const first = awaitingConfirmation(reply)
    ? `A person confirms the answer in Jira, on the Sore Spot panel of ${where}, or gives another: Not affected, Plan changed or Waiting, with a reason.`
    : `Answer in Jira, on the Sore Spot panel of ${where}: Not affected, Plan changed or Waiting, with a reason.`;
  // The follow-up's own pull request answers too, at a level that asks: one quick answer.
  const cure = reply.cards.some((card) => card.cure && card.answerable)
    ? ` This pull request is the follow-up of a sore spot it touches: there, “The follow-up’s fix” is the quick answer.`
    : '';
  return [
    '#### How to answer',
    `${first}${cure} The answer is given there, by a named person: a GitHub account is not a Jira account.`,
    afterAnswer(reply, wait),
  ];
}

/**
 * @param {CommentContext} context
 * @param {boolean} [checked] False when nothing was checked: the files were only listed.
 * @param {import('./types').BridgeCard[]} [cards] What was shown: the last words say why a
 *   card held its details back, for the reason that applies.
 */
const footer = ({ repository, sha, fileCount }, checked = true, cards = []) =>
  `<sub>${checked ? 'Checked' : 'Listed'} ${fileCount} ${fileCount === 1 ? 'file' : 'files'} of ${repository} at ${sha.slice(0, 7)}. Re-running this job checks again.${withheldWhy(cards)}</sub>`;

/** Every card answered, waiting only for a person to confirm it in Jira. */
const WAITING_FOR_A_PERSON = /waiting for a person to confirm/;

/**
 * The check's one line. Sore Spot's own line for a needed answer points to the Bitbucket card;
 * on GitHub the answer is given in Jira, so the line says that instead.
 * @param {import('./types').CheckReply} reply
 */
export function leadOf(reply) {
  if (reply.outcome !== 'answer_needed' || !reply.workItemKey) return reply.summary;
  // Every card answered, waiting only for a person to confirm: the summary already says so.
  if (WAITING_FOR_A_PERSON.test(reply.summary)) return reply.summary;
  const count = reply.cards.length;
  return `Sore Spot: this change touches ${count} ${count === 1 ? 'sore spot' : 'sore spots'} and an answer is needed. Answer in Jira, on the Sore Spot panel of ${reply.workItemKey}.`;
}

/** The answer kinds, as Jira's panel names them. */
const ANSWER_WORD = {
  not_affected: 'Not affected',
  plan_changed: 'Plan changed',
  waiting: 'Waiting',
  follow_up_fix: 'The follow-up’s fix',
};

/**
 * The verdict, in one of four fixed words: passes, held, answer needed, to confirm in Jira.
 * @param {import('./types').CheckReply} reply
 */
export function titleOf(reply) {
  if (reply.passes) return 'Sore Spot: passes';
  if (!reply.workItemKey) return 'Sore Spot: held';
  if (WAITING_FOR_A_PERSON.test(reply.summary)) return 'Sore Spot: to confirm in Jira';
  if (reply.outcome === 'answer_needed') return 'Sore Spot: answer needed';
  return 'Sore Spot: held';
}

/** @param {number} count */
const soreSpots = (count) => `${count} ${count === 1 ? 'sore spot' : 'sore spots'}`;

/**
 * Where the answers stand, in a few words: "not answered", "2 not answered", "answered Not
 * affected" where every answer is the same kind, "answered" where they differ, or "no answer
 * asked".
 * @param {readonly import('./types').BridgeCard[]} cards
 */
function answersOf(cards) {
  const unanswered = cards.filter((card) => card.answerable && !card.answer).length;
  if (unanswered)
    return unanswered === cards.length ? 'not answered' : `${unanswered} not answered`;
  const kinds = [...new Set(cards.flatMap((card) => (card.answer ? [card.answer.kind] : [])))];
  if (kinds.length === 0) return 'no answer asked';
  const word =
    kinds.length === 1
      ? ANSWER_WORD[/** @type {keyof typeof ANSWER_WORD} */ (kinds[0])]
      : undefined;
  return word ? `answered ${word}` : 'answered';
}

/** "waits for FERN-12": the key Sore Spot's own line names. */
const WAITS_FOR = /waits for ([A-Z][A-Z0-9_]{0,9}-[1-9]\d*)/;

/**
 * What the verdict is about, from a fixed set: the sore spots and their answers, the follow-up
 * waited for, or what is missing.
 * @param {import('./types').CheckReply} reply
 */
function detailOf(reply) {
  if (!reply.passes && !reply.workItemKey) return 'no Jira work item named';
  if (reply.outcome === 'cure') return 'this is the follow-up';
  if (reply.outcome === 'hands_off') return 'only a person may change this code';
  if (reply.outcome === 'waiting') {
    const key = WAITS_FOR.exec(reply.summary)?.[1];
    return `waits for ${key ?? 'a follow-up'} to ship`;
  }
  if (reply.cards.length === 0) return 'no sore spot';
  return `${soreSpots(reply.cards.length)}, ${answersOf(reply.cards)}`;
}

/**
 * The comment's one leading line, always the same three parts: the verdict, what it is about,
 * and the work item, linked to Jira where the link is plainly the Jira site's. "Sore Spot:
 * passes · 1 sore spot, answered Not affected · [WMR-110](https://…/browse/WMR-110)". The key
 * comes from the pull request: it is shown as text unless it is plainly a key.
 * @param {import('./types').CheckReply} reply
 */
export function leadLine(reply) {
  const key = reply.workItemKey;
  const link = key ? jiraLink(reply.workItemLink, key) : undefined;
  const where = key ? ` · ${link ? `[${plain(key)}](${link})` : plain(key)}` : '';
  return `${titleOf(reply)} · ${detailOf(reply)}${where}`;
}

/**
 * The comment for a check's reply.
 * @param {import('./types').CheckReply} reply
 * @param {CommentContext} context
 */
export function checkComment(reply, context) {
  return [
    MARKER,
    `### ${leadLine(reply)}`,
    ...(reply.passes ? [] : howToAnswer(reply, context.wait)),
    ...reply.cards.map((card, index) => cardBlock(card, index, reply.cards.length)),
    footer(context, true, reply.cards),
    ...fullMarker(reply.cards),
  ].join('\n\n');
}

/**
 * When Sore Spot could not check: said plainly, whether the check fails (the default) or
 * passes because the workflow set fail-open.
 * @param {string} why
 * @param {boolean} passes
 * @param {CommentContext} context
 */
export const notCheckedComment = (why, passes, context) =>
  [
    MARKER,
    '### Sore Spot: not checked',
    `${plain(why)} Nothing was checked in this pull request, ${passes ? 'and the check passes because this workflow sets fail-open' : 'so the check does not pass'}. Re-running this job tries again.`,
    footer(context, false),
  ].join('\n\n');

/**
 * Whether to write a comment: when something is shown, or one is already there to update.
 * @param {import('./types').CheckReply} reply
 */
export const worthAComment = (reply) =>
  !reply.passes || reply.cards.length > 0 || reply.outcome !== 'nothing';
