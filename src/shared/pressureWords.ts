/** The lines that put a follow-up's pressure into words, wherever it is listed. */
import { age, byWhom, formatDate, personName, plural, times, wordFor } from './format';
import type { CardStory } from './views/card';
import type { FollowUpPressure } from './views/pressure';

export const asksLine = (pressure: FollowUpPressure): string =>
  pressure.agentsMustAskIn > 0
    ? `Deploy it and agents no longer need to ask in ${plural(pressure.agentsMustAskIn, 'place')}.`
    : '';

export const runIntoLine = (pressure: FollowUpPressure): string =>
  pressure.runInto === 0
    ? '0'
    : `${pressure.runInto}, ${byWhom(pressure.byPeople, pressure.byAgents)}`;

export const rankLine = (pressure: FollowUpPressure): string =>
  pressure.labelCheck ? `Ranked ${pressure.rank} of ${pressure.of}. ${pressure.labelCheck}` : '';

/** "Hit 15 times · 3 waiting · open 173 days · labelled Low", for a narrow place. */
export const compactLine = (pressure: FollowUpPressure): string =>
  [
    pressure.cameBack ? `Its incident came back ${pressure.cameBack} times` : '',
    `Hit ${times(pressure.runInto)}`,
    `${pressure.workWaiting} waiting`,
    `open ${age(pressure.ageDays)}`,
    pressure.priorityName ? `labelled ${pressure.priorityName}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

/** An accepted risk, in one line: until when, by whom, and what that means for the card. */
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
