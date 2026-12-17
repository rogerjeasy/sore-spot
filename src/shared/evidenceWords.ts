/** How a follow-up's state and its evidence are put into words. Sore Spot always says how. */
import type { ReadChange, UnclearChange } from '../core/changeRecords';
import { changeOutcome } from '../core/changeRecords';
import type { FollowUpEvaluation } from '../core/lifecycle';
import { formatDayMonth, personName } from './format';
import { SENTENCE } from './words';

type Evaluated = Pick<
  FollowUpEvaluation,
  'verdict' | 'evidence' | 'doneAt' | 'deployedBeforeDoneDays' | 'spansRepositories'
>;

/** Across repositories, a deployment record heals nothing alone (core/lifecycle.ts). */
export const SPANS_REPOSITORIES_LINE =
  'Its sore spot spans several repositories, and a deployment record speaks for one: its owner confirms the fix is live.';

/** A deployment long before Done does not heal on its own (core/lifecycle.ts). */
export const deployedBeforeDoneLine = (days: number): string =>
  `Its last production deployment was ${days} ${days === 1 ? 'day' : 'days'} before it was marked Done; its owner confirms the fix is live.`;

const lowerFirst = (line: string): string => line.charAt(0).toLowerCase() + line.slice(1);

const deploymentOf = (change: ReadChange): string =>
  change.deployment.number === undefined
    ? change.deployment.pipeline
    : `Deployment ${change.deployment.number} of ${change.deployment.pipeline}`;

/** Evidence E5: "Deployed to Production by change ITO-181 (Deployment 14 of Billing:master)" */
export const deployedByChange = (change: ReadChange): string =>
  `Deployed to ${change.deployment.environment} by change ${change.key} (${deploymentOf(change)})`;

/** A change record that stopped short of production: "Deployed to Test by ITO-179; not yet to Production" */
export const notYetInProduction = (change: ReadChange): string =>
  `Deployed to ${change.deployment.environment} by ${change.key}; not yet to Production`;

/** What a work item's change records say, in one line: live, or how far it got. */
export const changeVerdictWords = (
  change: ReadChange,
  state: 'successful' | 'elsewhere',
): string => (state === 'successful' ? deployedByChange(change) : notYetInProduction(change));

const CONFIRMS = 'its owner confirms the fix is live';

/** "Change ITO-181 (Deployment 14 of Billing:master) to Production" */
const changeTo = (change: ReadChange): string =>
  `Change ${change.key} (${deploymentOf(change)}) to ${change.deployment.environment}`;

/** Why a change record cannot heal on its own, for what the record is. */
function unclearReasonWords(change: ReadChange, reason: UnclearChange): string {
  switch (reason.why) {
    case 'outcome':
      return reason.outcome
        ? `${changeTo(change)} was closed as “${reason.outcome}”, which does not say it deployed; ${CONFIRMS}`
        : `${changeTo(change)} was closed with no outcome Sore Spot can read; ${CONFIRMS}`;
    case 'creator':
      return `${changeTo(change)} was not created by a deployment integration or an app, as far as Jira shows; ${CONFIRMS}`;
    case 'edited':
      return `${changeTo(change)} was edited by a person after it was made, or its history could not be read; ${CONFIRMS}`;
    case 'repository':
      return repositoryWords(change, reason.named);
    case 'partial':
      return `${deployedByChange(change)}; it waits for a finished change from ${awaitedWords(reason.missing, reason.hidden ?? 0)}, so it heals nothing yet`;
  }
}

function repositoryWords(change: ReadChange, named: 'none' | 'other' | 'name_only'): string {
  if (named === 'none')
    return `${deployedByChange(change)}, but a sore spot it follows up names no repository to bind it to; ${CONFIRMS}, or names the repository at review`;
  if (named === 'name_only')
    return `${deployedByChange(change)}, but the change or its sore spot names the repository without its owner, which could be anyone’s ${change.deployment.repository}; ${CONFIRMS}`;
  return `${deployedByChange(change)}, but ${change.deployment.repository} is not a repository its sore spot names; ${CONFIRMS}`;
}

/**
 * The repositories still awaited, named only where the reader may see them: "acme/mobile",
 * "acme/mobile and another repository", or "another repository its sore spot names".
 */
function awaitedWords(shown: readonly string[], hidden: number): string {
  if (shown.length === 0) return 'another repository its sore spot names';
  const named = shown.join(', ');
  if (hidden === 0) return named;
  return `${named} and ${hidden === 1 ? 'another repository' : `${hidden} other repositories`}`;
}

/**
 * A change to production that cannot show it shipped the finished work: its outcome, its
 * maker or its repository does not bind it, Jira gives it no date, or it came long before
 * Done. It heals nothing on its own.
 */
export const unclearChangeWords = (
  change: ReadChange,
  why: { undated?: boolean; daysBeforeDone?: number; reason?: UnclearChange },
): string => {
  if (why.reason) return unclearReasonWords(change, why.reason);
  return why.daysBeforeDone !== undefined
    ? `${deployedByChange(change)} ${why.daysBeforeDone} ${why.daysBeforeDone === 1 ? 'day' : 'days'} before it was marked Done, so it may have shipped an earlier piece of the work; ${CONFIRMS}`
    : `${deployedByChange(change)}, but Jira gives no date for it, so it may have shipped an earlier piece of the work; ${CONFIRMS}`;
};

/** "Production" or, for a change that ended without deploying, "Production, Declined". */
const environmentOf = (change: ReadChange): string =>
  changeOutcome(change) === 'not_deployed'
    ? `${change.deployment.environment}, ${change.resolution ?? change.status ?? 'not deployed'}`
    : change.deployment.environment;

/** Change records that are not finished, or ended without deploying, say nothing about where the code runs. */
export const unfinishedChangesWords = (changes: readonly ReadChange[]): string => {
  const ended = changes.some((change) => changeOutcome(change) === 'not_deployed');
  return `Linked to ${changes.map((change) => `${change.key} (${environmentOf(change)})`).join(', ')}; ${ended ? 'none of them deployed' : 'not finished'}, so nothing is deployed yet`;
};

function deployedLine(evaluation: Evaluated): string {
  const evidence = evaluation.evidence;
  if (!evidence) return 'deployed';
  const when = `deployed ${formatDayMonth(evidence.at)}`;
  // A record made by hand is a named person's statement, never presented as a pipeline's.
  if (evidence.kind === 'E3' && evidence.by)
    return `${when} · recorded by hand by ${personName(evidence.by)}`;
  if (evidence.kind === 'E2') return `${when} · seen in the Teamwork Graph`;
  // A pipeline's report keeps its own words: which pipeline, which run.
  if (evidence.kind === 'E6') return `${when} · ${lowerFirst(evidence.readHow)}`;
  if (evidence.kind === 'E4')
    return `confirmed live by ${personName(evidence.by)}, ${formatDayMonth(evidence.at)}`;
  // A change record's own words were kept when it was read: which change, which pipeline.
  if (evidence.kind === 'E5') return evidence.readHow;
  return when;
}

/** Done, and not live: a change record may say how far the work got. */
function awaitingLine(evaluation: Evaluated): string {
  if (evaluation.deployedBeforeDoneDays !== undefined)
    return deployedBeforeDoneLine(evaluation.deployedBeforeDoneDays);
  if (evaluation.spansRepositories) return SPANS_REPOSITORIES_LINE;
  const state = evaluation.evidence?.state;
  const kind = evaluation.evidence?.kind;
  // A change record says how far it got; a pipeline's partial report what it still waits for.
  const said =
    (kind === 'E5' && (state === 'elsewhere' || state === 'unclear')) ||
    (kind === 'E6' && state === 'unclear');
  return said && evaluation.evidence
    ? evaluation.evidence.readHow
    : 'done · not yet deployed to production';
}

const WORDS: Record<FollowUpEvaluation['verdict'], (evaluation: Evaluated) => string> = {
  not_done: () => 'not done',
  declined: () => 'closed without being done',
  awaiting_deployment: awaitingLine,
  rolled_back: () => 'deployment rolled back',
  done_no_code: (evaluation) =>
    evaluation.doneAt ? `done ${formatDayMonth(evaluation.doneAt)}` : 'done',
  deployed: deployedLine,
  history: () => SENTENCE.historyEvidence,
};

export const evidenceLine = (evaluation: Evaluated): string =>
  WORDS[evaluation.verdict](evaluation);
