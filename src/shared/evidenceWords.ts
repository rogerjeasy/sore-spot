/** How a follow-up's state and its evidence are put into words. Sore Spot always says how. */
import type { FollowUpEvaluation } from '../core/lifecycle';
import { formatDayMonth, personName } from './format';
import { SENTENCE } from './words';

type Evaluated = Pick<FollowUpEvaluation, 'verdict' | 'evidence' | 'doneAt'>;

function deployedLine(evaluation: Evaluated): string {
  const evidence = evaluation.evidence;
  if (!evidence) return 'deployed';
  const when = `deployed ${formatDayMonth(evidence.at)}`;
  // A record made by hand is a named person's statement, never presented as a pipeline's.
  if (evidence.kind === 'E3' && evidence.by)
    return `${when} · recorded by hand by ${personName(evidence.by)}`;
  if (evidence.kind === 'E2') return `${when} · seen in the Teamwork Graph`;
  if (evidence.kind === 'E4')
    return `confirmed live by ${personName(evidence.by)}, ${formatDayMonth(evidence.at)}`;
  return when;
}

const WORDS: Record<FollowUpEvaluation['verdict'], (evaluation: Evaluated) => string> = {
  not_done: () => 'not done',
  declined: () => 'closed without being done',
  awaiting_deployment: () => 'done · not yet deployed to production',
  rolled_back: () => 'deployment rolled back',
  done_no_code: (evaluation) =>
    evaluation.doneAt ? `done ${formatDayMonth(evaluation.doneAt)}` : 'done',
  deployed: deployedLine,
  history: () => SENTENCE.historyEvidence,
};

export const evidenceLine = (evaluation: Evaluated): string =>
  WORDS[evaluation.verdict](evaluation);
