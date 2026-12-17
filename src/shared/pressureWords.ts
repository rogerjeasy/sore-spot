/** The lines that put a follow-up's pressure into words, wherever it is listed. */
import { age, byWhom, formatDate, personName, plural, times, wordFor } from './format';
import type { CardStory } from './views/card';
import type { FollowUpPressure } from './views/pressure';

/** The places where agents must ask, by kind: "7 files", "5 files and 2 services". */
export function askedPlaces(pressure: FollowUpPressure): string {
  const kinds = pressure.agentsMustAskKinds;
  if (!kinds) return plural(pressure.agentsMustAskIn, 'file or service', 'files or services');
  const parts = [
    kinds.files ? plural(kinds.files, 'file') : '',
    kinds.services ? plural(kinds.services, 'service') : '',
    kinds.repositories ? plural(kinds.repositories, 'repository', 'repositories') : '',
  ].filter(Boolean);
  return parts.length
    ? parts.join(' and ')
    : plural(pressure.agentsMustAskIn, 'file or service', 'files or services');
}

/**
 * What shipping it changes for agents, said where it is ranked: second to what it costs
 * people, and short.
 */
export const asksLine = (pressure: FollowUpPressure): string =>
  pressure.agentsMustAskIn > 0
    ? `Once it ships, agents may change its ${askedPlaces(pressure)} without a sign-off.`
    : '';

/** The same, said on the follow-up itself while it is unfinished. */
export const asksUntilLine = (pressure: FollowUpPressure): string =>
  pressure.agentsMustAskIn > 0
    ? `Until it is in production, agents changing its ${askedPlaces(pressure)} need a person’s sign-off.`
    : '';

export const runIntoLine = (pressure: FollowUpPressure): string =>
  pressure.runInto === 0
    ? '0'
    : `${pressure.runInto}, ${byWhom(pressure.byPeople, pressure.byAgents)}`;

/** "Ranks 1 of 7, though labelled Low." when the label disagrees; the plain rank otherwise. */
export const rankLine = (pressure: FollowUpPressure): string =>
  pressure.labelCheck ?? `Ranks ${pressure.rank} of ${pressure.of} among unfinished follow-ups.`;

/** The measures of the published rule, by name: what a line may leave out when said elsewhere. */
export type RankMeasure = 'incidents' | 'cameBack' | 'workWaiting' | 'runInto' | 'ageDays';

/** A hit count is always said with its window: "Hit 9 times in 30 days". */
export const hitsLine = (count: number): string => `Hit ${times(count)} in 30 days`;

/**
 * How a recurrence was counted: by title, always, and with a doubt when one title came more
 * than 20 times in 30 days (core/recurrence, ALERT_LIKE).
 */
export const matchedByTitle = (alertLike?: boolean): string =>
  alertLike ? 'matched by title; may be one alert repeating' : 'matched by title';

const cameBackWords = (pressure: FollowUpPressure): string =>
  `Its incident came back ${times(pressure.cameBack)} (${matchedByTitle(pressure.cameBackAlertLike)})`;

/**
 * "Hit 15 times in 30 days · 3 waiting · open 4 months · labelled Low", for a narrow place. A count at
 * zero is left out, and so are the measures a line beside it already says ("came back 161
 * times" once, not twice).
 */
export const compactLine = (
  pressure: FollowUpPressure,
  saidAlready: readonly RankMeasure[] = [],
): string => {
  const say = (measure: RankMeasure, count: number, words: string): string =>
    count > 0 && !saidAlready.includes(measure) ? words : '';
  return [
    say('cameBack', pressure.cameBack, cameBackWords(pressure)),
    say('runInto', pressure.runInto, hitsLine(pressure.runInto)),
    say('workWaiting', pressure.workWaiting, `${pressure.workWaiting} waiting`),
    say('ageDays', 1, `open ${age(pressure.ageDays)}`),
    pressure.priorityName ? `labelled ${pressure.priorityName}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
};

/** A follow-up's three counts, all at zero: said once instead of three rows of 0. */
export const NO_COUNTS_YET =
  'No change hit its code, no plan changed and no work waited on it in the last 30 days.';

/** An accepted risk, in one line: until when, by whom, and what that means for the card. */
/** The same, for a pull request: no person's name. */
export const acceptedUnnamed = (accepted: NonNullable<CardStory['accepted']>): string =>
  `A person accepted the risk until ${formatDate(accepted.until)}. Nothing is asked until then; on that date the sore spot opens again.`;

export const acceptedLine = (accepted: NonNullable<CardStory['accepted']>): string =>
  `${personName(accepted.by)} accepted the risk until ${formatDate(accepted.until)}. Nothing is asked until then; on that date the sore spot opens again.`;

/** The board's numbers: the words under each tile, and one sentence for the ones at zero. */
export const BOARD_NUMBER = {
  unfinished: (count: number): string => `unfinished ${wordFor(count, 'follow-up')}`,
  waiting: (count: number): string => `${wordFor(count, 'work item')} waiting on a follow-up`,
  plansChanged: (count: number): string =>
    `${wordFor(count, 'plan')} changed after a warning, 30 days`,
} as const;

const ZERO_NUMBER = {
  unfinished: 'no follow-up is unfinished',
  waiting: 'no work item is waiting on a follow-up',
  plansChanged: 'no plan changed after a warning in the last 30 days',
} as const;

export type BoardNumberName = keyof typeof ZERO_NUMBER;

/**
 * The only number left once the zeros are out, said as a sentence: one tile alone is
 * stretched across the page. "7 unfinished follow-ups; the oldest 2 years."
 */
export function oneNumberLine(name: BoardNumberName, count: number, oldestDays?: number): string {
  if (name === 'unfinished') {
    if (oldestDays === undefined) return `${plural(count, 'unfinished follow-up')}.`;
    return count === 1
      ? `1 unfinished follow-up, open ${age(oldestDays)}.`
      : `${count} unfinished follow-ups; the oldest ${age(oldestDays)}.`;
  }
  if (name === 'waiting') return `${plural(count, 'work item')} waiting on a follow-up.`;
  return `${plural(count, 'plan')} changed after a warning in the last 30 days.`;
}

/** Beside a number said as a sentence: opens the rows it counts. */
export const SHOW_ROWS = 'Show them';

/** A number at zero is left out as a tile and said once here: "No work item is waiting…". */
export function zeroNumbersLine(names: readonly BoardNumberName[]): string {
  if (names.length === 0) return '';
  const said = names.map((name) => ZERO_NUMBER[name]).join(', and ');
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`;
}

/** The dashboard gadget's one line of totals; a total at zero is left out. */
export function gadgetTotalsLine(numbers: {
  unfinishedFollowUps: number;
  workWaiting: number;
}): string {
  return [
    plural(numbers.unfinishedFollowUps, 'unfinished follow-up'),
    numbers.workWaiting > 0
      ? `${plural(numbers.workWaiting, 'work item')} waiting on a follow-up`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

interface RankReason {
  measure: RankMeasure;
  value: (pressure: FollowUpPressure) => number;
  said: (count: number, pressure: FollowUpPressure) => string;
  more: string;
}

/** The published rule's measures, in its order, each said the way a lead would say it. */
const RANK_REASONS: readonly RankReason[] = [
  {
    measure: 'incidents',
    value: (p) => p.incidents,
    said: (n) => `${plural(n, 'incident')} share it`,
    more: 'more',
  },
  {
    measure: 'cameBack',
    value: (p) => p.cameBack,
    said: (n, p) =>
      `its incident came back ${times(n)} since it opened (${matchedByTitle(p.cameBackAlertLike)})`,
    more: 'more',
  },
  {
    measure: 'workWaiting',
    value: (p) => p.workWaiting,
    said: (n) => `${plural(n, 'work item')} ${wordFor(n, 'waits', 'wait')} on it`,
    more: 'more',
  },
  {
    measure: 'runInto',
    value: (p) => p.runInto,
    said: (n) => `changes hit its code ${times(n)} in 30 days`,
    more: 'more',
  },
  {
    measure: 'ageDays',
    value: (p) => p.ageDays,
    said: (n) => `it has been open ${age(n)}`,
    more: 'longer',
  },
];

const capitalised = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** Why the first ranks first: the line, and the measures it names, so none is said twice. */
export interface WhyFirst {
  line: string;
  measures: RankMeasure[];
}

/** "more than any other follow-up", or "more than B, ranked second". */
function thanLine(reason: RankReason, rows: readonly FollowUpPressure[]): string {
  const [first, second] = rows as [FollowUpPressure, FollowUpPressure];
  const value = reason.value(first);
  return rows.slice(1).every((other) => value > reason.value(other))
    ? `${reason.more} than any other follow-up`
    : `${reason.more} than ${second.followUp.key}, ranked second`;
}

/**
 * The measure that leads. A recurrence that may be one alert repeating does not lead on its
 * own: the next measure on which the first beats the second does, if there is one.
 */
function leadOf(first: FollowUpPressure, second: FollowUpPressure) {
  const index = RANK_REASONS.findIndex((each) => each.value(first) !== each.value(second));
  const reason = RANK_REASONS[index];
  if (!reason || reason.measure !== 'cameBack' || !first.cameBackAlertLike) return { reason };
  const next = RANK_REASONS.slice(index + 1).find((each) => each.value(first) > each.value(second));
  return next ? { reason: next, alsoCameBack: true } : { reason };
}

/** Every measure before age: the ones two rows must share to tie before age decides. */
const BEFORE_AGE = RANK_REASONS.filter((reason) => reason.measure !== 'ageDays');

/**
 * Age decided it, but only after a tie on hits: say the tie, so age is not read as the whole
 * reason. "Tied with 2 others on hits (10 in 30 days); it ranks first because it is the oldest."
 */
function tiedOnHits(rows: readonly FollowUpPressure[]): WhyFirst | undefined {
  const [first] = rows as [FollowUpPressure];
  if (first.runInto === 0) return undefined;
  const others = rows
    .slice(1)
    .filter((other) => BEFORE_AGE.every((reason) => reason.value(other) === reason.value(first)));
  if (others.length === 0) return undefined;
  const tied = `${others.length} ${others.length === 1 ? 'other' : 'others'}`;
  return {
    line: `Tied with ${tied} on hits (${first.runInto} in 30 days); it ranks first because it is the oldest, open ${age(first.ageDays)}.`,
    measures: ['runInto', 'ageDays'],
  };
}

/**
 * Why the first follow-up ranks first, in one line: the first measure of the published rule
 * on which it beats the second, and its label when the label says otherwise. Computed from
 * the counts, never written by hand.
 */
export function whyFirst(rows: readonly FollowUpPressure[]): WhyFirst {
  const [first, second] = rows;
  if (!first) return { line: '', measures: [] };
  if (!second) return { line: 'It is the only unfinished follow-up.', measures: [] };
  const { reason, alsoCameBack } = leadOf(first, second);
  const tie = reason?.measure === 'ageDays' ? tiedOnHits(rows) : undefined;
  if (tie) return tie;
  if (!reason)
    return {
      line: `It ties with ${second.followUp.key} on every count, and is older.`,
      measures: [],
    };
  const said = `${reason.said(reason.value(first), first)}, ${thanLine(reason, rows)}.`;
  const lead =
    first.labelCheck && first.priorityName
      ? `Labelled ${first.priorityName}, yet ${said}`
      : capitalised(said);
  if (!alsoCameBack) return { line: lead, measures: [reason.measure] };
  return {
    line: `${lead} ${cameBackWords(first).replace('came back', 'also came back')}.`,
    measures: [reason.measure, 'cameBack'],
  };
}

export const whyFirstLine = (rows: readonly FollowUpPressure[]): string => whyFirst(rows).line;

/** The link from a ranked follow-up to its pressure: what the reader will find there. */
/**
 * UI Kit's Button takes no accessible label of its own, so a button repeated on every row
 * names its row in its text: a screen reader that lists the buttons can tell them apart.
 */
export const RANK_LINK = {
  first: 'Why it ranks first',
  here: (key: string): string => `Why ${key} ranks here`,
} as const;

/** "Assign" from the ranking: a lead gives a follow-up to someone, as themselves, in Jira. */
export const ASSIGN = {
  button: 'Assign',
  buttonFor: (key: string): string => `Assign ${key}`,
  label: 'Assign to',
  placeholder: 'Search for a person',
  choose: 'Choose a person to assign it to.',
  done: (key: string, name?: string): string =>
    name ? `${key} is assigned to ${name}.` : `${key} is assigned.`,
  notAllowed: (key: string): string =>
    `Jira does not let you assign ${key}. Assigning needs the "Assign work items" permission in its project; ask a project admin.`,
  notAssignable: (key: string): string =>
    `Jira would not assign ${key} to that person: they cannot be assigned work in its project.`,
  unknown: 'This work item is not a follow-up Sore Spot knows.',
} as const;
