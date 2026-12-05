/**
 * The lifecycle rule (architecture, section 7): given these records and this evidence,
 * what state is the sore spot in? Records decide. No model, and no person's opinion.
 *
 * A sore spot heals when every follow-up counts. A follow-up counts when its work item is
 * done, and either it has no code or there is evidence that it was deployed to production.
 */
import type {
  CodeStatement,
  DeploymentState,
  EvidenceKind,
  SoreSpotState,
  StatusCategory,
} from '../shared/domain';

export interface DeploymentEvidence {
  kind: EvidenceKind;
  state: DeploymentState;
  at: string;
  /** How the evidence was read, in plain words. Stored with the transition. */
  readHow: string;
  /** The named person behind a hand-recorded deployment or a confirmation. */
  by?: { accountId?: string; name?: string };
}

export interface FollowUpFact {
  workItemId: string;
  key: string;
  statusCategory: StatusCategory;
  /** Closed as "won't do". A declined follow-up never counts. */
  declined: boolean;
  doneAt?: string;
  /** What the owner said at review. */
  codeStatement: CodeStatement;
  /** What Jira's search says: true, false, or null when it cannot be read. */
  hasCommits: boolean | null;
  /** The latest evidence of deployment for this follow-up, if any. */
  evidence?: DeploymentEvidence;
}

export interface SiteFacts {
  /** A code host reports to Jira. Without one, the search can never say "has code". */
  hasCodeHost: boolean;
  /** A pipeline reports deployments to Jira. */
  hasDeploymentInfo: boolean;
  /** When Sore Spot was installed. Work done before it is history. */
  installedAt: string;
}

export type FollowUpVerdict =
  | 'not_done'
  | 'declined'
  | 'awaiting_deployment'
  | 'rolled_back'
  | 'done_no_code'
  | 'deployed'
  | 'history';

export interface FollowUpEvaluation {
  workItemId: string;
  key: string;
  counts: boolean;
  verdict: FollowUpVerdict;
  doneAt?: string;
  hasCode: boolean;
  evidence?: DeploymentEvidence;
}

const COUNTING: ReadonlySet<FollowUpVerdict> = new Set(['done_no_code', 'deployed', 'history']);

/** Where "has code" cannot be read, a follow-up is taken to have code (decision D22). */
export function hasCode(fact: FollowUpFact, site: SiteFacts): boolean {
  if (fact.codeStatement === 'no_code') return false;
  if (fact.codeStatement === 'has_code') return true;
  if (!site.hasCodeHost || fact.hasCommits === null) return true;
  return fact.hasCommits;
}

/** History: on a site with no deployment information, work done before the install counts. */
function isHistory(fact: FollowUpFact, site: SiteFacts): boolean {
  if (site.hasDeploymentInfo || !fact.doneAt) return false;
  return new Date(fact.doneAt).getTime() < new Date(site.installedAt).getTime();
}

function verdictFor(fact: FollowUpFact, site: SiteFacts): FollowUpVerdict {
  if (fact.declined) return 'declined';
  if (fact.statusCategory !== 'done') return 'not_done';
  if (fact.evidence?.state === 'rolled_back') return 'rolled_back';
  if (!hasCode(fact, site)) return 'done_no_code';
  if (fact.evidence?.state === 'successful') return 'deployed';
  return isHistory(fact, site) ? 'history' : 'awaiting_deployment';
}

export function evaluateFollowUp(fact: FollowUpFact, site: SiteFacts): FollowUpEvaluation {
  const verdict = verdictFor(fact, site);
  return {
    workItemId: fact.workItemId,
    key: fact.key,
    counts: COUNTING.has(verdict),
    verdict,
    doneAt: fact.doneAt,
    hasCode: hasCode(fact, site),
    evidence: fact.evidence,
  };
}

export interface LifecycleContext {
  current: SoreSpotState | undefined;
  /** The incident owner has approved the sore spot. Before that it can only be proposed. */
  approved: boolean;
  /** The site scan may bring an incident with nothing left unfinished straight to healed. */
  fromScan?: boolean;
  /** For an accepted sore spot: its review date has not yet been reached. */
  acceptanceActive?: boolean;
}

export interface LifecycleResult {
  state: SoreSpotState;
  changed: boolean;
  followUps: FollowUpEvaluation[];
}

function nextState(
  context: LifecycleContext,
  evaluations: readonly FollowUpEvaluation[],
): SoreSpotState {
  const everyFollowUpCounts = evaluations.every((evaluation) => evaluation.counts);
  // Retired is final: the code it named is gone.
  if (context.current === 'retired') return 'retired';
  if (context.current === 'accepted') {
    // An accepted risk lasts until its review date. If the work gets done after all, it heals.
    if (everyFollowUpCounts) return 'healed';
    return context.acceptanceActive ? 'accepted' : 'open';
  }
  if (context.current === 'healed') {
    // A healed sore spot reopens in one case: the deployment that healed it is rolled back.
    const rolledBack = evaluations.some((evaluation) => evaluation.verdict === 'rolled_back');
    return rolledBack ? 'open' : 'healed';
  }
  if (!context.approved) {
    return context.fromScan && everyFollowUpCounts ? 'healed' : 'proposed';
  }
  // Every open sore spot names at least one unfinished follow-up. With none, it is history.
  return everyFollowUpCounts ? 'healed' : 'open';
}

/** Decides the state from follow-ups the rule has already evaluated. */
export function decideLifecycle(
  context: LifecycleContext,
  evaluations: readonly FollowUpEvaluation[],
): LifecycleResult {
  const state = nextState(context, evaluations);
  return { state, changed: state !== context.current, followUps: [...evaluations] };
}

export interface LifecycleInput extends LifecycleContext {
  followUps: readonly FollowUpFact[];
  site: SiteFacts;
}

export function evaluateLifecycle(input: LifecycleInput): LifecycleResult {
  const evaluations = input.followUps.map((fact) => evaluateFollowUp(fact, input.site));
  return decideLifecycle(input, evaluations);
}
