/** The lines that put a follow-up's pressure into words, wherever it is listed. */
import { age, byWhom, formatDate, personName, plural, times } from './format';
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
/** The same, for a pull request: no person's name. */
export const acceptedUnnamed = (accepted: NonNullable<CardStory['accepted']>): string =>
  `A person accepted the risk until ${formatDate(accepted.until)}. Nothing is asked until then; on that date the sore spot opens again.`;

export const acceptedLine = (accepted: NonNullable<CardStory['accepted']>): string =>
  `${personName(accepted.by)} accepted the risk until ${formatDate(accepted.until)}. Nothing is asked until then; on that date the sore spot opens again.`;
