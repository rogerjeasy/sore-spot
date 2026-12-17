/**
 * The lifecycle rule (architecture, section 7): given these records and this evidence,
 * what state is the sore spot in? Records decide. No model, and no person's opinion.
 *
 * A sore spot heals when every follow-up counts. A follow-up counts when its work item is
 * done, and either it has no code or there is evidence that it was deployed to production.
 */
import type {
  CodeStatement,
  EvidenceKind,
  EvidenceState,
  SoreSpotState,
  StatusCategory,
} from '../shared/domain';

export interface DeploymentEvidence {
  kind: EvidenceKind;
  state: EvidenceState;
  at: string;
  /** How the evidence was read, in plain words. Stored with the transition. */
  readHow: string;
  /** The named person behind a hand-recorded deployment or a confirmation. */
  by?: { accountId?: string; name?: string };
  /**
   * The deployment it is about: a pipeline's run, the test pipeline's sequence; for a person's
   * confirmation (E4), whether a rollback was already on record when they confirmed.
   */
  deploymentSeq?: number;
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
  /**
   * What Jira's search says of commits naming this key: true, false, or null when it cannot be
   * read. Kept for the record only: the rule never reads it (see hasCode).
   */
  hasCommits: boolean | null;
  /** The latest evidence of deployment for this follow-up, if any. */
  evidence?: DeploymentEvidence;
  /** When the work item last left Done. A deployment before it does not count. */
  reopenedAt?: string;
  /**
   * The latest code change for this follow-up that Sore Spot knows: a merged pull request that
   * named its key. A deployment before it cannot have shipped that change, so it does not count.
   */
  codeChangedAt?: string;
  /**
   * False for a follow-up the marking rule linked to a reviewed sore spot and no owner has
   * approved yet. It may keep the sore spot open, and never counts towards a healing.
   */
  approved?: boolean;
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
  /**
   * The follow-up is not approved by the owner: whatever its verdict, it does not count. Its
   * verdict is still the records' own, so that a finished one does not reopen a healing.
   */
  unapproved?: boolean;
}

const time = (iso: string | undefined): number => (iso ? new Date(iso).getTime() : NaN);

const COUNTING: ReadonlySet<FollowUpVerdict> = new Set(['done_no_code', 'deployed', 'history']);

/**
 * A follow-up is taken to have code unless its incident's owner said at review that it has
 * none (decision D22). No commit naming its key is not "no code": commits often name another
 * key, or none at all. So Done in Jira alone never heals work that may still have to ship.
 */
export function hasCode(fact: Pick<FollowUpFact, 'codeStatement'>): boolean {
  return fact.codeStatement !== 'no_code';
}

/**
 * History: on a site with no deployment information, work done before the install counts.
 * A change record that deployed it only to Test or Staging is deployment information for this
 * very work item: done in Jira is then not healed, however old the work.
 */
function isHistory(fact: FollowUpFact, site: SiteFacts): boolean {
  if (site.hasDeploymentInfo || !fact.doneAt) return false;
  if (fact.evidence?.state === 'elsewhere') return false;
  return new Date(fact.doneAt).getTime() < new Date(site.installedAt).getTime();
}

function verdictFor(fact: FollowUpFact, site: SiteFacts): FollowUpVerdict {
  if (fact.declined) return 'declined';
  if (fact.statusCategory !== 'done') return 'not_done';
  if (fact.evidence?.state === 'rolled_back') return 'rolled_back';
  if (!hasCode(fact)) return 'done_no_code';
  if (fact.evidence?.state === 'successful') return 'deployed';
  return isHistory(fact, site) ? 'history' : 'awaiting_deployment';
}

/**
 * A deployment before the follow-up was reopened shipped the work as it was then. Done again,
 * the follow-up waits for a deployment after the reopening, as if it had none. So too a
 * deployment before the latest merged change that named the follow-up: it cannot have shipped
 * that change, such as a scaffolding commit deployed before the real fix. With no code change
 * known, a deployment counts whenever it was: deploying before moving to Done is common.
 */
function withCurrentEvidence(fact: FollowUpFact): FollowUpFact {
  const { evidence } = fact;
  if (evidence?.state !== 'successful') return fact;
  const after = [fact.reopenedAt, fact.codeChangedAt].map(time).filter((at) => !isNaN(at));
  if (after.length === 0) return fact;
  return time(evidence.at) < Math.max(...after) ? { ...fact, evidence: undefined } : fact;
}

export function evaluateFollowUp(given: FollowUpFact, site: SiteFacts): FollowUpEvaluation {
  const fact = withCurrentEvidence(given);
  const verdict = verdictFor(fact, site);
  const unapproved = given.approved === false;
  return {
    workItemId: fact.workItemId,
    key: fact.key,
    counts: COUNTING.has(verdict) && !unapproved,
    ...(unapproved ? { unapproved } : {}),
    verdict,
    doneAt: fact.doneAt,
    hasCode: hasCode(fact),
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
  /** For a healed sore spot: the follow-ups that counted when it healed (see countedAtHealing). */
  healedWith?: readonly string[];
  /** When Sore Spot was installed. Work done before it is history and never reopens a healing. */
  installedAt?: string;
}

export interface LifecycleResult {
  state: SoreSpotState;
  changed: boolean;
  followUps: FollowUpEvaluation[];
}

/**
 * Does this follow-up take a healing back? A healing is not a verdict for ever: it reopens when
 * the deployment it rested on is rolled back, when a follow-up is linked that is not finished,
 * and when a follow-up that counted is reopened or closed without being done. One that is
 * still done and merely has no deployment on record keeps the healing when it already counted
 * at the healing, or was done before Sore Spot was installed (history): reading a pipeline
 * that arrived later must not reopen years of history.
 */
function reopensHealing(evaluation: FollowUpEvaluation, context: LifecycleContext): boolean {
  if (evaluation.counts) return false;
  // Linked later and not approved, it is finished all the same: no reason to reopen.
  if (evaluation.unapproved && COUNTING.has(evaluation.verdict)) return false;
  if (evaluation.verdict !== 'awaiting_deployment') return true;
  if (context.healedWith?.includes(evaluation.workItemId)) return false;
  const doneBeforeInstall = time(evaluation.doneAt) < time(context.installedAt);
  return !doneBeforeInstall;
}

/** Before the owner approves, a sore spot can only be proposed, or arrive healed from the scan. */
const unapprovedState = (context: LifecycleContext, everyFollowUpCounts: boolean): SoreSpotState =>
  context.fromScan && everyFollowUpCounts ? 'healed' : 'proposed';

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
    const reopened = evaluations.some((evaluation) => reopensHealing(evaluation, context));
    if (!reopened) return 'healed';
    return context.approved ? 'open' : 'proposed';
  }
  if (!context.approved) return unapprovedState(context, everyFollowUpCounts);
  // Every open sore spot names at least one unfinished follow-up. An approved sore spot with
  // none promised nothing, so there is nothing to heal: it is history. A sore spot forms only
  // once work is linked, and a follow-up linked later takes it back to open.
  return everyFollowUpCounts ? 'healed' : 'open';
}

/**
 * The follow-ups that counted when a sore spot healed, read from what the healing transition
 * kept (the evaluations the rule saw). Anything unreadable gives none.
 */
export function countedAtHealing(evidence: unknown): string[] {
  const followUps = (evidence as { followUps?: unknown } | null | undefined)?.followUps;
  if (!Array.isArray(followUps)) return [];
  return followUps.flatMap((followUp: unknown) => {
    const { workItemId, counts } = (followUp ?? {}) as { workItemId?: unknown; counts?: unknown };
    return typeof workItemId === 'string' && counts === true ? [workItemId] : [];
  });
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
