// @ts-check
/**
 * The pull request comment: one per pull request, found again by a hidden marker, rewritten
 * on every check. Plain markdown. Every word that came from Jira is shown as text, never as
 * markup, a link or a mention.
 */

export const MARKER = '<!-- sore-spot-check -->';

const ANSWERS = {
  not_affected: 'Not affected',
  plan_changed: 'Plan changed',
  waiting: 'Waiting',
};

/**
 * Text from Jira, shown as text: no markup, no links, and no one is notified by an "@".
 * @param {string} text
 */
export const plain = (text) =>
  text
    .replace(/[\\`*_[\]<>|~#]/g, (character) => `\\${character}`)
    .replace(/@/g, '@​')
    .replace(/\s*\n\s*/g, ' ');

/** @param {import('./types').BridgeCard['answer']} answer */
function answerLine(answer) {
  if (!answer) return [];
  const kind = ANSWERS[/** @type {keyof typeof ANSWERS} */ (answer.kind)] ?? answer.kind;
  const unconfirmed = answer.unconfirmed ? ' (not yet confirmed by a person)' : '';
  return [`**Answer given:** ${kind}: “${plain(answer.line)}”${unconfirmed}`];
}

/**
 * @param {import('./types').BridgeCard} card
 * @param {number} index
 * @param {number} count
 */
const cardBlock = (card, index, count) =>
  [
    count > 1 ? `#### Sore spot ${index + 1} of ${count}` : '#### The sore spot',
    ...card.lines.map(plain),
    ...answerLine(card.answer),
  ].join('\n\n');

/** @param {import('./types').CheckReply} reply */
function howToAnswer(reply) {
  if (!reply.workItemKey) {
    return [
      '### What to do',
      'Name the Jira work item in the pull request title or branch, such as `FERN-22 Fix payouts`. Editing the title checks again.',
    ];
  }
  if (!reply.cards.some((card) => card.answerable)) return [];
  const where = reply.workItemLink
    ? `[${reply.workItemKey}](${reply.workItemLink})`
    : reply.workItemKey;
  return [
    '### How to answer',
    `Answer in Jira, on the Sore Spot panel of ${where}: Not affected, Plan changed or Waiting, with a reason. The answer is given there, by a named person: a GitHub account is not a Jira account.`,
    'Then re-run this job (Re-run jobs, on the check), and it checks again with the answer.',
  ];
}

/**
 * @param {object} context
 * @param {string} context.repository
 * @param {string} context.sha
 * @param {number} context.fileCount
 */
const footer = ({ repository, sha, fileCount }) =>
  `<sub>Checked ${fileCount} ${fileCount === 1 ? 'file' : 'files'} of ${repository} at ${sha.slice(0, 7)}. Re-running this job checks again. A sore spot of a restricted incident says only whom to ask.</sub>`;

/**
 * The check's one line. Sore Spot's own line for a needed answer points to the Bitbucket card;
 * on GitHub the answer is given in Jira, so the line says that instead.
 * @param {import('./types').CheckReply} reply
 */
export function leadOf(reply) {
  if (reply.outcome !== 'answer_needed' || !reply.workItemKey) return reply.summary;
  const count = reply.cards.length;
  return `Sore Spot: this change touches ${count} ${count === 1 ? 'sore spot' : 'sore spots'} and an answer is needed. Answer in Jira, on the Sore Spot panel of ${reply.workItemKey}.`;
}

/**
 * The comment for a check's reply.
 * @param {import('./types').CheckReply} reply
 * @param {{ repository: string; sha: string; fileCount: number }} context
 */
export function checkComment(reply, context) {
  const title = reply.passes ? 'Sore Spot: passes' : 'Sore Spot: does not pass yet';
  return [
    MARKER,
    `### ${title}`,
    plain(leadOf(reply)),
    ...reply.cards.map((card, index) => cardBlock(card, index, reply.cards.length)),
    ...(reply.passes ? [] : howToAnswer(reply)),
    footer(context),
  ].join('\n\n');
}

/**
 * When Sore Spot could not check: the check passes, and says so.
 * @param {string} why
 * @param {{ repository: string; sha: string; fileCount: number }} context
 */
export const notCheckedComment = (why, context) =>
  [
    MARKER,
    '### Sore Spot: not checked',
    `${plain(why)} This pull request was not checked, so the check passes. Re-running this job tries again.`,
    footer(context),
  ].join('\n\n');

/**
 * Whether to write a comment: when something is shown, or one is already there to update.
 * @param {import('./types').CheckReply} reply
 */
export const worthAComment = (reply) =>
  !reply.passes || reply.cards.length > 0 || reply.outcome !== 'nothing';
