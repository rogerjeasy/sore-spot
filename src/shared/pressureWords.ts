/** The lines that put a follow-up's pressure into words, wherever it is listed. */
import { days, plural } from './format';
import type { FollowUpPressure } from './views/pressure';

export const asksLine = (pressure: FollowUpPressure): string =>
  pressure.agentsMustAskIn > 0
    ? `Deploy it and agents no longer need to ask in ${plural(pressure.agentsMustAskIn, 'place')}.`
    : '';

export const runIntoLine = (pressure: FollowUpPressure): string =>
  pressure.runInto === 0
    ? '0'
    : `${pressure.runInto}, by ${plural(pressure.byPeople, 'person', 'people')} and ${plural(pressure.byAgents, 'agent')}`;

export const rankLine = (pressure: FollowUpPressure): string =>
  pressure.labelCheck ? `Ranked ${pressure.rank} of ${pressure.of}. ${pressure.labelCheck}` : '';

/** "Run into 15 · 3 waiting · open 173 days · labelled Low", for a narrow place. */
export const compactLine = (pressure: FollowUpPressure): string =>
  [
    `Run into ${pressure.runInto}`,
    `${pressure.workWaiting} waiting`,
    `open ${days(pressure.ageDays)}`,
    pressure.priorityName ? `labelled ${pressure.priorityName}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
