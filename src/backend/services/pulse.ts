/**
 * The pulse (architecture, section 7.5). Jira tells an app nothing when a deployment
 * succeeds, so every five minutes Sore Spot asks Jira's search about the follow-ups that
 * are done and not yet seen deployed. Evidence E1. A follow-up found deployed is evaluated
 * by the ordinary rule; the pulse itself decides nothing.
 *
 * It runs under a time budget well inside its function's 120 seconds. What it finds and has no
 * time left to evaluate goes on in a queued job, and so does its watch for rollbacks.
 */
import { DAY_MS, PRESSURE_WINDOW_DAYS } from '../../shared/domain';
import type { Job } from '../jobs/queue';
import { enqueue } from '../jobs/queue';
import type { EffectiveSettings } from '../../shared/settings';
import {
  findAnyProduction,
  findAnyRollback,
  findDeployed,
  findRolledBack,
} from '../jira/deployments';
import { findSoreSpots, listSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems, markDeploymentLooked } from '../store/catalogue/workItems';
import { recordEvidence } from '../store/ledger/evidence';
import type { SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import { dueForReview } from './acceptance';
import { ROLLBACK_ON_RECORD } from './confirmLive';
import { watchChangeRecords } from './deploymentChanges';
import { awaitingRepositories } from './pipelineCoverage';
import { settleForWorkItem, settleSoreSpots } from './lifecycle';

const E1_SUCCESS = 'Jira’s search found a successful deployment to production for this work item.';
const E1_WHILE_OPEN =
  'Jira’s search found a successful deployment to production for this work item while it was still open.';
const E1_ROLLBACK = 'Jira’s search found that the production deployment was rolled back.';
const E4_ROLLBACK =
  'Jira’s search found a rollback beside a production deployment, after the follow-up was confirmed live.';

/** How long one pulse works before handing the rest to the queue: its function has 120 seconds. */
export const PULSE_BUDGET_MS = 75_000;

type Cause = 'lifecycle' | 'rollback';
type SettleJob = Extract<Job, { type: 'settle' }>;

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Evaluates each id until the deadline; the rest go to a queued job. One that fails is logged,
 * and the others go on.
 */
async function settleUntil(
  ids: readonly string[],
  target: 'workItemIds' | 'soreSpotIds',
  cause: Cause,
  deadline: number,
): Promise<void> {
  for (let index = 0; index < ids.length; index += 1) {
    if (Date.now() >= deadline) {
      await enqueue({ type: 'settle', cause, [target]: ids.slice(index) });
      return;
    }
    await settleOne(ids[index] ?? '', target, cause);
  }
}

async function settleOne(
  id: string,
  target: 'workItemIds' | 'soreSpotIds',
  cause: Cause,
): Promise<void> {
  try {
    if (target === 'workItemIds') await settleForWorkItem(id, cause);
    else await settleSoreSpots([id], { cause });
  } catch (error) {
    console.error(`pulse: ${id} could not be evaluated: ${reasonOf(error)}`);
  }
}

/** A queued job of what a pulse had no time for: every id, one at a time. */
export async function settleHandedOn(job: SettleJob): Promise<void> {
  for (const id of job.workItemIds ?? []) await settleOne(id, 'workItemIds', job.cause);
  for (const id of job.soreSpotIds ?? []) await settleOne(id, 'soreSpotIds', job.cause);
}

const unique = (followUps: readonly FollowUp[]): FollowUp[] => [
  ...new Map(followUps.map((followUp) => [followUp.item.id, followUp])).values(),
];

/**
 * Asked of Jira's search: a done follow-up that awaits deployment, and an open one with no
 * deployment yet, so that the first look comes long before the work is done. Not one deployed
 * long before Done, nor one reopened since it was done: the deployment from before would be
 * found again. Their owner confirms the fix is live, or a pipeline reports a new deployment.
 */
function isWatched({ item, evaluation }: FollowUp): boolean {
  if (item.reopenedAt || item.declined) return false;
  // A pipeline's partial report: only another report or a person's confirmation moves it on.
  if (evaluation.evidence?.kind === 'E6' && evaluation.evidence.state === 'unclear') return false;
  if (evaluation.verdict === 'awaiting_deployment')
    return evaluation.deployedBeforeDoneDays === undefined;
  // A deployment or a rollback on record: only a new report or a person's word moves it on.
  return evaluation.verdict === 'not_done' && evaluation.evidence === undefined;
}

/**
 * Marks the follow-ups the search was asked about for the first time and found no production
 * deployment of any kind. One with a mixed or failed history on record is not: a later hit
 * could be that old deployment, so it stays undated.
 */
async function markFirstLooks(notDeployed: readonly FollowUp[]): Promise<void> {
  const first = notDeployed
    .filter(({ item }) => item.deploymentLookedAt === undefined)
    .map(({ item }) => item.id);
  if (first.length === 0) return;
  const onRecord = await findAnyProduction(first);
  const none = first.filter((id) => !onRecord.has(id));
  if (none.length) await markDeploymentLooked(none);
}

/**
 * Jira's search says only that a production deployment exists, never when. So a hit is dated,
 * as now, only for a follow-up the search was asked about before and found none: the deployment
 * came since. One already on record at the first look may be months old, such as a first
 * scaffolding pull request naming the follow-up: it is not recorded, and heals nothing on its
 * own (the panel says why, and its owner confirms the fix is live). A deployment dated while the
 * work item is still open counts as one before Done, so a Done more than a week later waits for
 * its owner too (core/lifecycle.ts).
 */
async function findDeployments(followUps: readonly FollowUp[]): Promise<string[]> {
  const watched = followUps.filter(isWatched);
  const deployed = await findDeployed(watched.map((followUp) => followUp.item.id));
  const found = watched.filter(
    ({ item }) => deployed.has(item.id) && item.deploymentLookedAt !== undefined,
  );
  // The search cannot say which repository deployed: where a sore spot names several and one
  // has not reported, it heals nothing.
  const awaiting = found.length
    ? await awaitingRepositories(found.map(({ item }) => item.id))
    : new Set<string>();
  const dated = found.filter(({ item }) => !awaiting.has(item.id));
  for (const { item } of dated) {
    await recordEvidence({
      workItemId: item.id,
      kind: 'E1',
      state: 'successful',
      readHow: item.statusCategory === 'done' ? E1_SUCCESS : E1_WHILE_OPEN,
      world: item.world,
    });
  }
  await markFirstLooks(watched.filter(({ item }) => !deployed.has(item.id)));
  return dated.map(({ item }) => item.id);
}

/** A healed sore spot is watched for a rollback for thirty days. */
async function findRollbacks(settings: EffectiveSettings): Promise<string[]> {
  const since = Date.now() - PRESSURE_WINDOW_DAYS * DAY_MS;
  const healed = (await listSoreSpots({ states: ['healed'] })).filter(
    (soreSpot: SoreSpotWithState) => new Date(soreSpot.stateAt).getTime() >= since,
  );
  const followUps = unique(await loadFollowUps(healed, settings));
  // Only what Jira's own records showed can be rolled back by them. A deployment recorded
  // by hand is rolled back by hand.
  const watched = followUps.filter((followUp) => followUp.evaluation.evidence?.kind === 'E1');
  const rolledBack = await findRolledBack(watched.map((followUp) => followUp.item.id));
  await recordRollbacks(watched, rolledBack, E1_ROLLBACK);
  // A person's confirmation (E4) is watched too: any rollback the search finds beside a
  // production deployment takes it back, unless one was on record when they confirmed.
  const confirmed = followUps.filter(({ evaluation }) => {
    const evidence = evaluation.evidence;
    return evidence?.kind === 'E4' && evidence.deploymentSeq !== ROLLBACK_ON_RECORD;
  });
  const undone = await findAnyRollback(confirmed.map((followUp) => followUp.item.id));
  await recordRollbacks(confirmed, undone, E4_ROLLBACK);
  return [...rolledBack, ...undone];
}

async function recordRollbacks(
  followUps: readonly FollowUp[],
  rolledBack: ReadonlySet<string>,
  readHow: string,
): Promise<void> {
  for (const { item } of followUps.filter((followUp) => rolledBack.has(followUp.item.id))) {
    await recordEvidence({
      workItemId: item.id,
      kind: 'E1',
      state: 'rolled_back',
      readHow,
      world: item.world,
    });
  }
}

/** An accepted risk is looked at again on its review date: the sore spot opens again. */
async function returnAccepted(deadline: number): Promise<void> {
  const accepted = await listSoreSpots({ states: ['accepted'] });
  if (accepted.length === 0) return;
  const due = await dueForReview(accepted);
  const ids = due.map((soreSpot) => soreSpot.id);
  await settleUntil(ids, 'soreSpotIds', 'lifecycle', deadline);
}

const WAITING_STATES = ['open', 'proposed', 'accepted'] as const;

/**
 * The Automation hint (architecture, section 7.5): a flow says a deployment succeeded for
 * this work item, so the pulse's own search runs for it now. The hint is never evidence;
 * only what Jira's search finds is.
 */
export async function lookNow(workItemId: string): Promise<void> {
  const settings = await readSettings();
  const roles = await listRolesOfWorkItems([workItemId]);
  const soreSpots = (
    await findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))])
  ).filter((soreSpot) => (WAITING_STATES as readonly string[]).includes(soreSpot.state));
  if (soreSpots.length === 0) return;
  const followUps = unique(await loadFollowUps(soreSpots, settings)).filter(
    (followUp) => followUp.item.id === workItemId,
  );
  const deployed = await findDeployments(followUps);
  for (const id of deployed) await settleForWorkItem(id, 'lifecycle');
}

/**
 * Evidence E5: a follow-up whose change record reached only Test or Staging, or reached
 * production with no date or long before Done, is asked again whether one has reached
 * production since. A change record moving on tells Sore Spot nothing,
 * so it is read here, on every site, with or without a pipeline. Follow-ups never deployed
 * anywhere cost nothing: they are read when they change.
 */
async function watchShortOfProduction(
  followUps: readonly FollowUp[],
  deadline: number,
): Promise<void> {
  const short = followUps.filter(
    ({ evaluation }) =>
      evaluation.verdict === 'awaiting_deployment' &&
      evaluation.evidence?.kind === 'E5' &&
      (evaluation.evidence.state === 'elsewhere' || evaluation.evidence.state === 'unclear'),
  );
  const moved = await watchChangeRecords(short.map((followUp) => followUp.item.id));
  await settleUntil(moved, 'workItemIds', 'lifecycle', deadline);
}

/** Rollbacks of what healed: evaluated until the deadline, the rest in a queued job. */
export async function watchRollbacks(deadline = Number.POSITIVE_INFINITY): Promise<void> {
  const settings = await readSettings();
  if (!settings.site.hasDeploymentInfo) return;
  const rolledBack = await findRollbacks(settings);
  await settleUntil(rolledBack, 'workItemIds', 'rollback', deadline);
}

export async function pulse(started = Date.now()): Promise<void> {
  const deadline = started + PULSE_BUDGET_MS;
  const settings = await readSettings();
  // Review dates pass on every site, with or without a pipeline.
  await returnAccepted(deadline);
  // An accepted sore spot still heals if its work is done and shipped after all.
  const waiting = await listSoreSpots({ states: [...WAITING_STATES] });
  const followUps = unique(await loadFollowUps(waiting, settings));
  await watchShortOfProduction(followUps, deadline);
  // Without a pipeline that reports to Jira, there is nothing for the search to find.
  if (!settings.site.hasDeploymentInfo) return;
  const deployed = await findDeployments(followUps);
  await settleUntil(deployed, 'workItemIds', 'lifecycle', deadline);
  // Past the budget, the watch for rollbacks goes on in the queue, never skipped.
  if (Date.now() >= deadline) return enqueue({ type: 'pulse_rollbacks' });
  await watchRollbacks(deadline);
}
