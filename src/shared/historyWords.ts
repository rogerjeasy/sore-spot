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

/**
 * How a sore spot ended, for the Healed tab. Done in Jira is not healed: follow-ups closed
 * before Sore Spot was installed, or done with no deployment on record, are said as such, and
 * never held to the target or asked whether the cure held.
 */
export type EndedHow = 'deployed' | 'beforeInstall' | 'doneNoDeployment';

interface EndedFollowUp {
  counts?: boolean;
  verdict?: string;
  doneAt?: string;
}

export function endedHow(
  transition: { state: string; cause?: string; evidence?: unknown },
  installedAt: string,
): EndedHow | undefined {
  if (transition.state !== 'healed') return undefined;
  const followUps = ((transition.evidence as { followUps?: EndedFollowUp[] } | undefined)
    ?.followUps ?? []) as EndedFollowUp[];
  const counted = followUps.filter((followUp) => followUp.counts);
  if (counted.some((followUp) => followUp.verdict === 'deployed')) return 'deployed';
  const installed = new Date(installedAt).getTime();
  const before = (followUp: EndedFollowUp): boolean =>
    followUp.verdict === 'history' ||
    (followUp.doneAt !== undefined && new Date(followUp.doneAt).getTime() < installed);
  if (counted.length === 0) return transition.cause === 'scan' ? 'beforeInstall' : 'deployed';
  return counted.every(before) ? 'beforeInstall' : 'doneNoDeployment';
}

/** What the Healed tab says instead of a deployment, for a sore spot that ended without one. */
export const ENDED = {
  beforeInstall: 'Closed before Sore Spot was installed',
  beforeInstallLine:
    'Its follow-ups were done before Sore Spot was installed. No deployment was checked.',
  doneNoDeployment: 'Done in Jira, no code to deploy',
  doneNoDeploymentLine:
    'Its owner said the follow-ups have no code to deploy, so Done in Jira ended it.',
  /** The heading above sore spots that ended before Sore Spot was installed. */
  beforeInstallTitle: (count: number): string => `Closed before Sore Spot was installed (${count})`,
} as const;
