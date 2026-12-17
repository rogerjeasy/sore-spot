/**
 * The lozenge Jira shows on the panel's collapsed header: one short status, so a sore spot is
 * noticed before anyone opens the panel. Nothing when nothing applies.
 */

/** Jira's lozenge colours for a dynamic status, the same as on every Sore Spot screen. */
export type StatusTone = 'default' | 'inprogress' | 'moved' | 'new' | 'removed' | 'success';

/** What the status is read from: Sore Spot's own records about this one work item. */
export interface PanelStatusFacts {
  /** Keys of the follow-ups this work waits for. */
  waitingOn: string[];
  /** A change of this work touched an open sore spot that asks, and gave no answer. */
  answerNeeded: boolean;
  /** This work is a follow-up, done in Jira and not yet deployed to production. */
  doneNotDeployed: boolean;
  /** Open sore spots this work is the incident of, a follow-up of, or touched. */
  open: number;
  /** Sore spots of this work nobody has reviewed yet. */
  toReview: number;
  /** Every sore spot of this work healed. */
  healed: boolean;
}

export interface PanelStatus {
  label: string;
  tone: StatusTone;
}

/** Beside a short label in a narrow header: the state first, in two to four words. */
const waitingLabel = (keys: readonly string[]): string =>
  keys.length > 1 ? `Waiting on ${keys.length} follow-ups` : `Waiting on ${keys[0]}`;

const openLabel = (count: number): string =>
  count === 1 ? 'Open sore spot' : `Open: ${count} sore spots`;

/** In order: what this work waits on, what it is asked, what it still owes, then the rest. */
export function panelStatus(facts: PanelStatusFacts): PanelStatus | undefined {
  if (facts.waitingOn.length) return { label: waitingLabel(facts.waitingOn), tone: 'moved' };
  if (facts.answerNeeded) return { label: 'Answer needed', tone: 'removed' };
  if (facts.doneNotDeployed) return { label: 'Done, not deployed', tone: 'moved' };
  if (facts.open > 0) return { label: openLabel(facts.open), tone: 'removed' };
  if (facts.toReview > 0) return { label: 'To review', tone: 'default' };
  if (facts.healed) return { label: 'Healed', tone: 'success' };
  return undefined;
}
