/**
 * The lozenge Jira shows on the panel's collapsed header: one short status, so a sore spot is
 * noticed before anyone opens the panel. It leads with what the open panel leads with: this work
 * item's own state. Sore spots other incidents left on the same files come after, as a count, so
 * a shipped follow-up never reads "open" because someone else's sore spot is. Nothing when
 * nothing applies.
 */
import { CONFIRM_ALL, FOLLOW_UP_VERDICT } from './verdictWords';

/** Jira's lozenge colours for a dynamic status, the same as on every Sore Spot screen. */
export type StatusTone = 'default' | 'inprogress' | 'moved' | 'new' | 'removed' | 'success';

/**
 * What this work item itself is to Sore Spot. As a follow-up: shipped, done in Jira but not
 * deployed, or not deployed. As an incident: its sore spot is to review, open, or healed.
 */
export type OwnState =
  'shipped' | 'doneNotDeployed' | 'notDeployed' | 'toReview' | 'soreSpot' | 'healed';

/** What the status is read from: Sore Spot's own records about this one work item. */
export interface PanelStatusFacts {
  /** Keys of the follow-ups this work waits for. */
  waitingOn: string[];
  /** This work item's own state; absent where it is neither a follow-up nor an incident. */
  own?: OwnState;
  /** Sore spots of other incidents that a change of this work touched. */
  others: {
    /** Still open (or accepted), answered or not. */
    open: number;
    /** One of them asks for an answer, and this change gave none. */
    answerNeeded: boolean;
    /** Answers given that still wait for a person to confirm them. */
    toConfirm: number;
    /** Answers given that stand. */
    answered: number;
  };
}

export interface PanelStatus {
  label: string;
  tone: StatusTone;
}

const OWN: Record<OwnState, PanelStatus> = {
  shipped: { label: FOLLOW_UP_VERDICT.shipped, tone: 'success' },
  doneNotDeployed: { label: FOLLOW_UP_VERDICT.doneInJira, tone: 'moved' },
  notDeployed: { label: FOLLOW_UP_VERDICT.notDeployed, tone: 'removed' },
  toReview: { label: 'To review', tone: 'default' },
  soreSpot: { label: 'Sore spot', tone: 'removed' },
  healed: { label: 'Healed', tone: 'success' },
};

/**
 * Own states that ask nothing more of this work. When another incident's sore spot on the same
 * files asks something (an answer, a confirmation), that is said instead, as it asks the reader.
 */
const QUIET: ReadonlySet<OwnState> = new Set(['shipped', 'healed', 'toReview']);

/**
 * Jira reserves the lozenge's width and squeezes the panel's title and label to fit beside it,
 * so every label stays at about twelve characters; counts are left to the open panel.
 */
const waitingLabel = (keys: readonly string[]): string =>
  keys.length > 1 ? `Waiting on ${keys.length}` : `Waiting on ${keys[0]}`;

/** What other incidents' sore spots on the same files ask of the reader, if anything. */
function othersAsk(others: PanelStatusFacts['others']): PanelStatus | undefined {
  if (others.answerNeeded) return { label: 'Answer needed', tone: 'removed' };
  if (others.toConfirm) return { label: CONFIRM_ALL.word, tone: 'moved' };
  return undefined;
}

/** In order, as the open panel: what this work waits on, what it is, then what it touched. */
export function panelStatus(facts: PanelStatusFacts): PanelStatus | undefined {
  const { own, others } = facts;
  if (facts.waitingOn.length) return { label: waitingLabel(facts.waitingOn), tone: 'moved' };
  if (own) {
    const status = OWN[own];
    return QUIET.has(own) ? (othersAsk(others) ?? status) : status;
  }
  const asked = othersAsk(others);
  if (asked) return asked;
  if (others.answered) return { label: 'Answered', tone: 'success' };
  if (others.open === 1) return { label: 'Sore spot', tone: 'removed' };
  if (others.open > 1) return { label: `${others.open} sore spots`, tone: 'removed' };
  return undefined;
}
