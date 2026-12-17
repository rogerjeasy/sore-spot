/**
 * Hits from history, in words: where "times hit" says some of its count was read from the
 * repository's git history by backfill, not seen live on a pull request or by an agent.
 */
import type { SoreSpotState } from './domain';
import { plural } from './format';

/** Under the hit count: "Includes 36 past changes read from git history by backfill." */
export const historyNote = (fromHistory: number | undefined): string =>
  fromHistory
    ? `Includes ${plural(fromHistory, 'past change')} read from git history by backfill.`
    : '';

/** On a row behind the count: a past commit has no work item, so this says what it is. */
export const HISTORY_ROW = 'A past commit, from git history';

/**
 * The line beside a change of state in a sore spot's history. The lozenge already says the
 * state, so the line says what the change means, never the state's word again ("● Open Open").
 */
export const STATE_TITLE: Record<SoreSpotState, string> = {
  proposed: 'Proposed from the incident’s records',
  open: 'Changes to its files and services are warned from now on',
  healed: 'Every follow-up is in production: changes are no longer warned',
  accepted: 'The risk of a declined follow-up was accepted until a review date',
  retired: 'The code it named is gone or rewritten',
};

/** The same, for a change of state that has a reason of its own. */
export const TRANSITION_TITLE = {
  reopened: 'The deployment was rolled back',
  openAgain: 'The review date of the accepted risk was reached',
  healedOnScan: 'Found with nothing left unfinished',
} as const;
