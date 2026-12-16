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

/** Zero width: breaks a link or a mention without changing what a person reads. */
const ZERO_WIDTH = '\u200b';

/**
 * Text from Jira, shown as text: no markup, no links, no images, and no one is notified by an
 * "@". GitHub turns a bare "https://..." or "www...." into a link, so both are broken too.
 * @param {string} text
 */
export const plain = (text) =>
  String(text)
    .replace(/[\\`*_[\]<>|~#&()!]/g, (character) => `\\${character}`)
    .replace(/@/g, `@${ZERO_WIDTH}`)
    .replace(/:\/\//g, `://${ZERO_WIDTH}`)
    .replace(/www\./gi, (www) => `${www.slice(0, 3)}${ZERO_WIDTH}.`)
    .replace(/\s*\n\s*/g, ' ');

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

/** @param {import('./types').BridgeCard['answer']} answer */
function answerLine(answer) {
  if (!answer) return [];
  const kind = ANSWERS[/** @type {keyof typeof ANSWERS} */ (answer.kind)] ?? plain(answer.kind);
  const confirmed = answer.unconfirmed
    ? ' (not yet confirmed by a person)'
    : answer.confirmedOn
      ? ` (confirmed by a person in Jira, ${plain(answer.confirmedOn)})`
      : '';
  return [`**Answer given:** ${kind}: “${plain(answer.line)}”${confirmed}`];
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
  const key = plain(reply.workItemKey);
  const link = jiraLink(reply.workItemLink, reply.workItemKey);
  const where = link ? `[${key}](${link})` : key;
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
  // Every card answered, waiting only for a person to confirm: the summary already says so.
  if (/waiting for a person to confirm/.test(reply.summary)) return reply.summary;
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
 * When Sore Spot could not check: said plainly, whether the check fails (the default) or
 * passes because the workflow set fail-open.
 * @param {string} why
 * @param {boolean} passes
 * @param {{ repository: string; sha: string; fileCount: number }} context
 */
export const notCheckedComment = (why, passes, context) =>
  [
    MARKER,
    '### Sore Spot: not checked',
    `${plain(why)} Nothing was checked in this pull request, ${passes ? 'and the check passes because this workflow sets fail-open' : 'so the check does not pass'}. Re-running this job tries again.`,
    footer(context),
  ].join('\n\n');

/**
 * Whether to write a comment: when something is shown, or one is already there to update.
 * @param {import('./types').CheckReply} reply
 */
export const worthAComment = (reply) =>
  !reply.passes || reply.cards.length > 0 || reply.outcome !== 'nothing';
