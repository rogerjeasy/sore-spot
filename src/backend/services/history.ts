/**
 * A sore spot's history, in words: every change of state with what the rule saw, and every
 * named decision. This is what lets a healing be shown, not only claimed.
 */
import type { FollowUpEvaluation } from '../../core/lifecycle';
import type { SoreSpotState } from '../../shared/domain';
import { evidenceLine } from '../../shared/evidenceWords';
import type { HistoryEntry } from '../../shared/views/review';
import { listDecisions } from '../store/ledger/decisions';
import { listTransitions } from '../store/ledger/transitions';
import type { DecisionRow, TransitionRow } from '../store/rows';
import { toPerson } from './refs';

const STATE_TITLE: Record<SoreSpotState, string> = {
  proposed: 'Proposed from the incident’s records',
  open: 'Open',
  healed: 'Healed',
  accepted: 'Accepted: the risk of a declined follow-up was accepted until a review date',
  retired: 'Retired: the code it named is gone or rewritten',
};

const DECISION_TITLE: Record<string, string> = {
  approve: 'Words, places and follow-ups approved',
  record_deployment: 'Production deployment recorded by hand, through the test pipeline',
  record_rollback: 'Rollback recorded by hand, through the test pipeline',
  pipeline_deployment: 'Production deployment reported by a pipeline, through the paired bridge',
  pipeline_rollback: 'Production rollback reported by a pipeline, through the paired bridge',
  report_files: 'Files the fix changed, reported for the owner to approve',
  approve_files: 'Files from a merged pull request, approved by the owner',
  request_hunt: 'A hunt for the same cause was asked for',
  close_hunt: 'The hunt was closed before an agent reported',
  report_hunt: 'A hunt proposed places with the same cause, for the owner to approve',
  hand_to_agent: 'A follow-up was handed to an agent with its cure brief',
  open_cleanup: 'The stopgap may go: cleanup task opened',
  accept_risk: 'Risk accepted until a review date',
  retire: 'Sore spot retired',
  change_follow_ups: 'Which work counts as a follow-up was changed',
  remove_places: 'Places were removed from the sore spot',
  report_rename: 'A renamed file was reported, for the owner to confirm',
  confirm_live:
    'A follow-up was confirmed live by a named person (no deployment record could be used)',
  approve_rename: 'A renamed file is followed: its new path matches as well',
  reject_rename: 'A reported rename was turned down',
  approve_repository:
    'A repository from a deployment record was approved: a change there gets a planning note',
  reject_repository: 'A repository from a deployment record was turned down',
};

/** A decision may keep plain lines of what it changed, after its reason. */
const detailLines = (detail: unknown): string[] => {
  const lines = (detail as { lines?: unknown } | undefined)?.lines;
  return Array.isArray(lines)
    ? lines.filter((line): line is string => typeof line === 'string')
    : [];
};

interface StoredEvidence {
  followUps?: Array<FollowUpEvaluation & { title?: string }>;
  /** A decided transition (accepted, retired) keeps the reason and the person. */
  reason?: string;
  by?: { name?: string };
}

/** A decided transition says why, in the decider's words, and who decided. */
const decidedLines = (evidence: StoredEvidence): string[] =>
  evidence.reason ? [`“${evidence.reason}” — ${evidence.by?.name ?? 'a named person'}`] : [];

function transitionTitle(transition: TransitionRow, previous?: TransitionRow): string {
  if (transition.state === 'open' && previous?.state === 'healed')
    return 'Reopened: the deployment was rolled back';
  if (transition.state === 'open' && previous?.state === 'accepted')
    return 'Open again: the review date of the accepted risk was reached';
  if (transition.state === 'healed' && transition.cause === 'scan')
    return 'Healed: found with nothing left unfinished';
  return STATE_TITLE[transition.state];
}

function fromTransition(transition: TransitionRow, previous?: TransitionRow): HistoryEntry {
  const evidence = (transition.evidence ?? {}) as StoredEvidence;
  return {
    at: transition.at,
    state: transition.state,
    title: transitionTitle(transition, previous),
    lines: evidence.reason
      ? decidedLines(evidence)
      : (evidence.followUps ?? []).map((followUp) => `${followUp.key} · ${evidenceLine(followUp)}`),
  };
}

const fromDecision = (decision: DecisionRow): HistoryEntry => ({
  at: decision.at,
  title: DECISION_TITLE[decision.kind] ?? decision.kind,
  lines: [...(decision.reason ? [decision.reason] : []), ...detailLines(decision.detail)],
  by: toPerson(decision.byAccountId, decision.byName),
});

export async function historyOf(soreSpotId: string): Promise<HistoryEntry[]> {
  const [transitions, decisions] = await Promise.all([
    listTransitions(soreSpotId),
    listDecisions(soreSpotId),
  ]);
  const entries = [
    ...transitions.map((transition, index) => fromTransition(transition, transitions[index - 1])),
    ...decisions.map(fromDecision),
  ];
  return entries.sort((a, b) => a.at.localeCompare(b.at));
}
