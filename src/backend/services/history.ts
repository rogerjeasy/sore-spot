/**
 * A sore spot's history, in words: every change of state with what the rule saw, and every
 * named decision. This is what lets a healing be shown, not only claimed.
 */
import type { FollowUpEvaluation } from '../../core/lifecycle';
import { evidenceLine } from '../../shared/evidenceWords';
import { endedHow, STATE_TITLE, TRANSITION_TITLE } from '../../shared/historyWords';
import type { HistoryEntry } from '../../shared/views/review';
import { listDecisions } from '../store/ledger/decisions';
import { listTransitions } from '../store/ledger/transitions';
import type { DecisionRow, TransitionRow } from '../store/rows';
import { toPerson } from './refs';

const DECISION_TITLE: Record<string, string> = {
  approve: 'Words, files and follow-ups approved',
  record_deployment: 'Production deployment recorded by hand, through the test pipeline',
  record_rollback: 'Rollback recorded by hand, through the test pipeline',
  pipeline_deployment: 'Production deployment reported by a pipeline, through the paired bridge',
  pipeline_rollback: 'Production rollback reported by a pipeline, through the paired bridge',
  report_files: 'Files the fix changed, reported for the owner to approve',
  approve_files: 'Files from a merged pull request, approved by the owner',
  request_hunt: 'A hunt for the same cause was asked for',
  close_hunt: 'The hunt was closed before an agent reported',
  report_hunt: 'A hunt proposed files with the same cause, for the owner to approve',
  hand_to_agent: 'A follow-up was handed to an agent with its brief',
  open_cleanup: 'The stopgap may go: cleanup task opened',
  accept_risk: 'Risk accepted until a review date',
  retire: 'Sore spot retired',
  change_follow_ups: 'Which work counts as a follow-up was changed',
  remove_places: 'Files or services were removed from the sore spot',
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
  if (transition.state === 'open' && previous?.state === 'healed') return TRANSITION_TITLE.reopened;
  if (transition.state === 'open' && previous?.state === 'accepted')
    return TRANSITION_TITLE.openAgain;
  if (transition.state === 'healed' && transition.cause === 'scan')
    return TRANSITION_TITLE.healedOnScan;
  return STATE_TITLE[transition.state];
}

/** A line of a change of state, with the follow-up it names, if any, so a screen can gate it. */
interface TransitionLine {
  text: string;
  workItemId?: string;
}

function transitionLines(transition: TransitionRow): TransitionLine[] {
  const evidence = (transition.evidence ?? {}) as StoredEvidence;
  if (evidence.reason) return decidedLines(evidence).map((text) => ({ text }));
  return (evidence.followUps ?? []).map((followUp) => ({
    text: `${followUp.key} · ${evidenceLine(followUp)}`,
    workItemId: followUp.workItemId,
  }));
}

function fromTransition(
  transition: TransitionRow,
  previous?: TransitionRow,
  installedAt?: string,
): HistoryEntry {
  const ended = installedAt ? endedHow(transition, installedAt) : undefined;
  return {
    at: transition.at,
    state: transition.state,
    title: transitionTitle(transition, previous),
    lines: transitionLines(transition).map((line) => line.text),
    ...(ended ? { ended } : {}),
  };
}

/** The lines of the latest healing, each with the follow-up it names. */
export async function healingLines(soreSpotId: string): Promise<TransitionLine[]> {
  const transitions = await listTransitions(soreSpotId);
  const healing = [...transitions].reverse().find((transition) => transition.state === 'healed');
  return healing ? transitionLines(healing) : [];
}

const fromDecision = (decision: DecisionRow): HistoryEntry => ({
  at: decision.at,
  title: DECISION_TITLE[decision.kind] ?? decision.kind,
  lines: [...(decision.reason ? [decision.reason] : []), ...detailLines(decision.detail)],
  by: toPerson(decision.byAccountId, decision.byName),
});

/** `installedAt` says, for each healing, whether a deployment ended it (historyWords.endedHow). */
export async function historyOf(soreSpotId: string, installedAt?: string): Promise<HistoryEntry[]> {
  const [transitions, decisions] = await Promise.all([
    listTransitions(soreSpotId),
    listDecisions(soreSpotId),
  ]);
  const entries = [
    ...transitions.map((transition, index) =>
      fromTransition(transition, transitions[index - 1], installedAt),
    ),
    ...decisions.map(fromDecision),
  ];
  return entries.sort((a, b) => a.at.localeCompare(b.at));
}
