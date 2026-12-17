/**
 * The pulse (architecture, section 7.5). Jira tells an app nothing when a deployment
 * succeeds, so every five minutes Sore Spot asks Jira's search about the follow-ups that
 * are done and not yet seen deployed. Evidence E1. A follow-up found deployed is evaluated
 * by the ordinary rule; the pulse itself decides nothing.
 */
import { DAY_MS, PRESSURE_WINDOW_DAYS } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import { findAnyRollback, findDeployed, findRolledBack } from '../jira/deployments';
import { findSoreSpots, listSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { recordEvidence } from '../store/ledger/evidence';
import type { SoreSpotWithState } from '../store/rows';
import { readSettings } from '../store/support/settings';
import type { FollowUp } from './followUps';
import { loadFollowUps } from './followUps';
import { dueForReview } from './acceptance';
import { ROLLBACK_ON_RECORD } from './confirmLive';
import { watchChangeRecords } from './deploymentChanges';
import { settleForWorkItem, settleSoreSpots } from './lifecycle';

const E1_SUCCESS = 'Jira’s search found a successful deployment to production for this work item.';
const E1_ROLLBACK = 'Jira’s search found that the production deployment was rolled back.';
const E4_ROLLBACK =
  'Jira’s search found a rollback beside a production deployment, after the follow-up was confirmed live.';

const unique = (followUps: readonly FollowUp[]): FollowUp[] => [
  ...new Map(followUps.map((followUp) => [followUp.item.id, followUp])).values(),
];

async function findDeployments(followUps: readonly FollowUp[]): Promise<string[]> {
  const awaiting = followUps.filter(
    (followUp) => followUp.evaluation.verdict === 'awaiting_deployment',
  );
  const deployed = await findDeployed(awaiting.map((followUp) => followUp.item.id));
  for (const { item } of awaiting.filter((followUp) => deployed.has(followUp.item.id))) {
    await recordEvidence({
      workItemId: item.id,
      kind: 'E1',
      state: 'successful',
      readHow: E1_SUCCESS,
      world: item.world,
    });
  }
  return [...deployed];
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
async function returnAccepted(settings: EffectiveSettings): Promise<void> {
  const accepted = await listSoreSpots({ states: ['accepted'] });
  if (accepted.length === 0) return;
  const due = await dueForReview(accepted);
  if (due.length === 0) return;
  await settleSoreSpots(
    due.map((soreSpot) => soreSpot.id),
    { cause: 'lifecycle', settings },
  );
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
 * Evidence E5: a follow-up whose change record reached only Test or Staging is asked again
 * whether one has reached production since. A change record moving on tells Sore Spot nothing,
 * so it is read here, on every site, with or without a pipeline. Follow-ups never deployed
 * anywhere cost nothing: they are read when they change.
 */
async function watchShortOfProduction(followUps: readonly FollowUp[]): Promise<void> {
  const short = followUps.filter(
    ({ evaluation }) =>
      evaluation.verdict === 'awaiting_deployment' &&
      evaluation.evidence?.kind === 'E5' &&
      evaluation.evidence.state === 'elsewhere',
  );
  const moved = await watchChangeRecords(short.map((followUp) => followUp.item.id));
  for (const workItemId of moved) await settleForWorkItem(workItemId, 'lifecycle');
}

export async function pulse(): Promise<void> {
  const settings = await readSettings();
  // Review dates pass on every site, with or without a pipeline.
  await returnAccepted(settings);
  // An accepted sore spot still heals if its work is done and shipped after all.
  const waiting = await listSoreSpots({ states: [...WAITING_STATES] });
  const followUps = unique(await loadFollowUps(waiting, settings));
  await watchShortOfProduction(followUps);
  // Without a pipeline that reports to Jira, there is nothing for the search to find.
  if (!settings.site.hasDeploymentInfo) return;
  const deployed = await findDeployments(followUps);
  for (const workItemId of deployed) await settleForWorkItem(workItemId, 'lifecycle');
  const rolledBack = await findRollbacks(settings);
  for (const workItemId of rolledBack) await settleForWorkItem(workItemId, 'rollback');
}
