/**
 * How a card says its follow-ups and what to watch for, short enough for the narrow panel:
 * one follow-up and how many more, counts without a zero, and one thought per sentence.
 */
import { plural, times } from './format';
import type { CardView, FollowUpLine, PublicCardFacts } from './views/card';
import { ANSWER_WORD } from './words';

/** A Jira key, or a public task number such as T242620 that a sample's key replaced. */
const KEY = String.raw`(?:[A-Z][A-Z0-9]*-\d+|T\d+)`;

/** "WMR-14, finding why X, is not done." at the end, after a stop or a colon. */
const KEY_THEN_CLAUSE = new RegExp(String.raw`(^|[.:;]\s+)(${KEY}), ([^.]+?), is not done\.$`);
/** "Why X, WMR-14, is not done." at the end, after a stop or a colon. */
const CLAUSE_THEN_KEY = new RegExp(String.raw`(^|[.:;]\s+)([^.:;]+?), (${KEY}), is not done\.$`);

/** Lower the first letter, unless the word is an acronym such as "ATS". */
const lowerFirst = (text: string): string =>
  /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;

function stillOpenEnding(text: string): { head: string; key: string; clause: string } | undefined {
  const keyFirst = KEY_THEN_CLAUSE.exec(text);
  const clauseFirst = keyFirst ? undefined : CLAUSE_THEN_KEY.exec(text);
  const found = keyFirst ?? clauseFirst;
  if (!found) return undefined;
  const [whole, separator = ''] = found;
  const [key = '', clause = ''] = keyFirst ? [found[2], found[3]] : [found[3], found[2]];
  const head = text.slice(0, text.length - whole.length);
  // What came before a colon is closed as a sentence of its own.
  return { head: separator.trim() ? `${head}. ` : head, key, clause };
}

/**
 * Words that end on a follow-up that "is not done" say it as a line of its own instead:
 * "Still open: WMR-14, why restarted frontends stayed marked down." Other words are kept.
 */
export function tidyWatchFor(text: string): string {
  const trimmed = text.trim();
  const ending = stillOpenEnding(trimmed);
  if (!ending) return trimmed;
  return `${ending.head}Still open: ${ending.key}, ${lowerFirst(ending.clause)}.`;
}

/**
 * What a public repository's card may say beside "details are kept in Jira": the files that
 * matched (public in that repository already) and each follow-up's key and status. Never an
 * incident's words, a title or a name.
 */
export function publicCardLines(facts: PublicCardFacts | undefined): string[] {
  if (!facts) return [];
  const files = facts.files.length ? [`Matched: ${facts.files.join(', ')}.`] : [];
  // One line for every follow-up, so the comment does not repeat itself once a follow-up.
  const keys = facts.followUps.map(({ key, doneInJira }) =>
    doneInJira ? `${key} (done in Jira)` : key,
  );
  const followUps = keys.length
    ? [
        `${keys.length === 1 ? 'Follow-up' : 'Follow-ups'} not yet in production: ${keys.join(', ')}.`,
      ]
    : [];
  const unnamed = facts.unnamedFollowUps
    ? [
        `${facts.unnamedFollowUps === 1 ? '1 more follow-up is' : `${facts.unnamedFollowUps} more follow-ups are`} not named here.`,
      ]
    : [];
  return [...files, ...followUps, ...unnamed];
}

/** "And 1 follow-up you cannot open.": counted on a card, never named. */
export const hiddenFollowUpsLine = (hidden: number): string =>
  `And ${hidden === 1 ? '1 follow-up' : `${hidden} follow-ups`} you cannot open.`;

/** "Hit 10 times in 30 days", and the work waiting for it only when there is some. */
export function followUpCounts(line: Pick<FollowUpLine, 'runInto' | 'waiting'>): string {
  const hits = `Hit ${times(line.runInto)} in 30 days`;
  return line.waiting > 0 ? `${hits} · ${plural(line.waiting, 'task')} waiting` : hits;
}

/** The follow-up that matters most first: hit most, then most work waiting, then oldest. */
const byWeight = (a: FollowUpLine, b: FollowUpLine): number =>
  b.runInto - a.runInto || b.waiting - a.waiting || b.ageDays - a.ageDays;

/** On the panel a card names one open follow-up, and how many more the full card lists. */
export function compactStillOpen(lines: readonly FollowUpLine[]): {
  top?: FollowUpLine;
  more: number;
} {
  const [top] = [...lines].sort(byWeight);
  return { top, more: Math.max(0, lines.length - 1) };
}

/** "and 3 more, on the full card" */
export const moreOpenLine = (more: number): string => `and ${more} more, on the full card`;

/**
 * The panel's first line once every card that asks is answered: the answers in words, and
 * that nothing more is asked here.
 */
export function answeredLine(cards: readonly Pick<CardView, 'currentAnswer'>[]): string {
  const kinds = [
    ...new Set(cards.flatMap((card) => (card.currentAnswer ? [card.currentAnswer.kind] : []))),
  ];
  const words = kinds.map((kind) => ANSWER_WORD[kind]).join(', ');
  return `Answered: ${words}. Nothing more is asked of this work here.`;
}
