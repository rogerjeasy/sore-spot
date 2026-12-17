// @ts-check
/**
 * One sore spot in the pull request comment: a collapsed block whose one line says which
 * incident it is, holding what happened, what to watch for, the follow-ups still open and the
 * answer given. Sore Spot sends a card as lines of text; this reads them back by their opening
 * words, and shows any line it does not know as it came. Every word from Jira stays text.
 *
 * A pull request may be public, so no person is named: an owner is "has an owner", and a risk
 * is accepted by "a person".
 */
import { plain, ZERO_WIDTH } from './plain.mjs';

const ANSWERS = {
  not_affected: 'Not affected',
  plan_changed: 'Plan changed',
  waiting: 'Waiting',
  follow_up_fix: 'The follow-up’s fix',
};

const ENTITIES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '#': '&#35;',
};

/**
 * Text from Jira inside HTML (the block's one line): markdown is not read there, so entities
 * keep it text. An "@", an address and an issue number are broken as in `plain`.
 * @param {string} text
 */
export const htmlText = (text) =>
  String(text)
    .replace(/[&<>"'#]/g, (character) => ENTITIES[/** @type {keyof typeof ENTITIES} */ (character)])
    .replace(/@/g, `@${ZERO_WIDTH}`)
    .replace(/:\/\//g, `://${ZERO_WIDTH}`)
    .replace(/www\./gi, (www) => `${www.slice(0, 3)}${ZERO_WIDTH}.`)
    .replace(/\s+/g, ' ')
    .trim();

/** @param {string} text */
const withoutStop = (text) => text.trim().replace(/\.+$/, '');

/** "Sore spot: WMR-4, 8 January 2020. Server errors in every data centre." */
const HEAD = /^Sore spot: ([^,]+), ([^.]+)\. (.+)$/;
/**
 * "Still open: WMR-14 Title, open 30 days, no owner. Hit 8 times in the last 30 days, 0 tasks
 * waiting." An age reads in days, months or years.
 */
const STILL_OPEN =
  /^Still open: (\S+) (.+), (open \d+ (?:days?|weeks?|months?|years?)|done in Jira but not yet deployed to production), (owner .+|no owner|has an owner)\. Hit (\d+ times?) in the last 30 days, (\d+ tasks? waiting)\.$/;
const RESTRICTED = 'A restricted incident left an open sore spot on this code.';
/** Why a card says so little, without a word of the incident: Jira limits who may read it. */
const RESTRICTED_WHY = 'A restricted incident is one only some people may open in Jira';
/** On a public repository every card is withheld for that reason, and says so. */
const KEPT_IN_JIRA = 'Details are kept in Jira because this repository is public.';
/** "Open FERN-22 in Jira to read them." */
const OPEN_IN_JIRA = /^Open (\S+) in Jira to read them\.$/;

/**
 * The card tells the incident's story: its key, date and title, and what happened. A restricted
 * card says only whom to ask.
 * @param {import('./types').BridgeCard} card
 */
export const isShownInFull = (card) => card.lines.some((line) => HEAD.test(line));

/**
 * Why a card held its details back, said once under the comment for the reason that applies:
 * a public repository, or a restricted incident. Nothing when every card is shown in full.
 * @param {import('./types').BridgeCard[]} cards
 */
export function withheldWhy(cards) {
  const lines = cards.flatMap((card) => card.lines);
  if (lines.includes(KEPT_IN_JIRA))
    return ' This repository is public, so each sore spot names only the files that matched, its follow-ups’ keys and status, the work item to open in Jira and whom to ask.';
  if (lines.includes(RESTRICTED))
    return ` ${RESTRICTED_WHY}, so its sore spot says only whom to ask.`;
  return '';
}

/**
 * No person's name. Sore Spot already sends none to a pull request; this is a second layer, for
 * a Sore Spot from before that: an owner becomes "has an owner", and whoever accepted a risk
 * "A person".
 * @param {string} line
 */
export const withoutNames = (line) =>
  line
    .replace(/^(Still open: .+), owner .+?\. (Hit \d+ times?)/, '$1, has an owner. $2')
    .replace(
      /^((?:Risk )?[Aa]ccepted): .+? accepted the risk until /,
      '$1: A person accepted the risk until ',
    );

/**
 * One follow-up still open, as a short list item.
 * @param {string} line
 */
function stillOpenItem(line) {
  const parts = STILL_OPEN.exec(line);
  if (!parts) return `- ${plain(withoutNames(line).replace(/^Still open: /, ''))}`;
  const [, key = '', title = '', state = '', owner, hit, waiting] = parts;
  const ownerWords = owner === 'no owner' ? 'no owner' : 'has an owner';
  const stateWords = state.startsWith('done') ? 'done in Jira, not yet deployed' : state;
  return `- ${plain(key)} ${plain(withoutStop(title))} (${stateWords}, ${ownerWords}, hit ${hit} in the last 30 days, ${waiting})`;
}

/** @param {import('./types').BridgeCard['answer']} answer */
export function answerLine(answer) {
  if (!answer) return [];
  const kind = ANSWERS[/** @type {keyof typeof ANSWERS} */ (answer.kind)] ?? plain(answer.kind);
  const confirmed = answer.unconfirmed
    ? ' (not yet confirmed by a person)'
    : answer.confirmedOn
      ? ` (confirmed by a person in Jira, ${plain(answer.confirmedOn)})`
      : '';
  // A restricted card's answer arrives without its words: the kind and confirmation remain.
  const words = answer.line ? `: “${plain(answer.line)}”` : '';
  return [`**Answer given:** ${kind}${words}${confirmed}`];
}

/**
 * Which incident, in a few words: "WMR-4, 8 January 2020, Server errors ...".
 * @param {string[]} lines
 */
function titleOf(lines) {
  const head = lines.map((line) => HEAD.exec(line)).find(Boolean);
  if (head) return `${head[1]}, ${head[2]}, ${withoutStop(head[3] ?? '')}`;
  const ask = lines.find((line) => line.startsWith('Ask: '));
  const askWords = ask ? `, ${withoutStop(ask).replace('Ask: ', 'ask ')}` : '';
  if (lines.includes(KEPT_IN_JIRA)) {
    const key = lines.map((line) => OPEN_IN_JIRA.exec(line)?.[1]).find(Boolean);
    // The files that matched are public in the repository already: they lead the line.
    const files = lines.find((line) => line.startsWith('Matched: '));
    const lead = files ? `${withoutStop(files.slice('Matched: '.length))}, ` : '';
    return `${lead}details in Jira${key ? ` on ${key}` : ''}${askWords}`;
  }
  if (lines.includes(RESTRICTED))
    return `a restricted incident (only some people may open it in Jira)${ask ? `, ${withoutStop(ask).replace('Ask: ', 'ask ')}` : ''}`;
  return withoutStop(lines[0] ?? 'a sore spot');
}

/** @param {import('./types').BridgeCard} card */
function stateOf(card) {
  if (card.answer?.unconfirmed) return ' (answered, waiting for a person to confirm)';
  if (card.answer) {
    const kind = ANSWERS[/** @type {keyof typeof ANSWERS} */ (card.answer.kind)];
    return kind ? ` (answered: ${kind})` : ' (answered)';
  }
  return card.answerable ? ' (answer needed)' : '';
}

/**
 * The block's inside: every line in its order, the follow-ups still open as one list where the
 * first of them stood, then the answer.
 * @param {import('./types').BridgeCard} card
 */
function bodyOf(card) {
  const open = card.lines.filter((line) => line.startsWith('Still open: '));
  /** @type {string[]} */
  const body = [];
  for (const line of card.lines) {
    if (HEAD.test(line)) continue;
    if (line === open[0]) body.push(['Still open:', ...open.map(stillOpenItem)].join('\n'));
    else if (!line.startsWith('Still open: ')) body.push(plain(withoutNames(line)));
  }
  return [...body, ...answerLine(card.answer)];
}

/**
 * @param {import('./types').BridgeCard} card
 * @param {number} index
 * @param {number} count
 */
export function cardBlock(card, index, count) {
  const name = count > 1 ? `Sore spot ${index + 1}` : 'Sore spot';
  const summary = htmlText(`${name}: ${titleOf(card.lines)}${stateOf(card)}`);
  return [`<details><summary>${summary}</summary>`, ...bodyOf(card), '</details>'].join('\n\n');
}
