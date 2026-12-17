/**
 * Evidence E2: a production deployment the graph showed for a follow-up, read as a person, and
 * only one it gives a date for, and none while a production rollback is undated. Recorded only
 * when it says something new, then the lifecycle rule runs as for any evidence.
 */
import type { GraphVerdict } from '../../core/chain';
import { graphAddsEvidence, productionVerdict } from '../../core/chain';
import { formatDate } from '../../shared/format';
import type { ChainItem } from '../../shared/views/chain';
import type { Requester } from '../requester';
import { latestEvidence, recordEvidence } from '../store/ledger/evidence';
import type { SoreSpotWithState } from '../store/rows';
import { settleForWorkItem } from './lifecycle';

/**
 * The verdict the graph's dated production deployments give. No success while a production
 * rollback is undated: it may be the newest, and an older dated success must not heal over it.
 */
function datedVerdict(item: ChainItem): GraphVerdict | undefined {
  const undatedRollback = item.deployments.some(
    (deployment) =>
      !deployment.at &&
      deployment.environmentType === 'production' &&
      deployment.state === 'rolled_back',
  );
  // A deployment the graph gives no date for is skipped: stored as now, it would count after
  // a follow-up was reopened, and heal it on a deployment from before.
  const verdict = productionVerdict(item.deployments.filter((deployment) => deployment.at));
  // An undated rollback vetoes only a success: a dated rollback is still recorded.
  return verdict?.state === 'successful' && undatedRollback ? undefined : verdict;
}

const readHow = (verdict: GraphVerdict, viewer: Requester): string => {
  const { deployment } = verdict;
  const where = deployment.environment || 'production';
  const when = deployment.at ? ` on ${formatDate(deployment.at)}` : '';
  const verb = verdict.state === 'successful' ? 'deployed to' : 'rolled back in';
  return `The Teamwork Graph, read as ${viewer.name ?? 'a person'}, shows ${deployment.name} ${verb} ${where}${when}.`;
};

/** Records what the chain shows of each follow-up, and returns the keys it changed. */
export async function recordGraphEvidence(
  soreSpot: SoreSpotWithState,
  items: readonly ChainItem[],
  viewer: Requester,
): Promise<string[]> {
  const followUps = items.filter((item) => item.role === 'follow_up');
  const latest = new Map(
    (await latestEvidence(followUps.map((item) => item.workItem.id))).map((row) => [
      row.workItemId,
      row,
    ]),
  );
  const changed: string[] = [];
  for (const item of followUps) {
    const verdict = datedVerdict(item);
    if (!verdict || !graphAddsEvidence(verdict, latest.get(item.workItem.id))) continue;
    await recordEvidence({
      workItemId: item.workItem.id,
      kind: 'E2',
      state: verdict.state,
      readHow: readHow(verdict, viewer),
      byAccountId: viewer.accountId,
      byName: viewer.name,
      deploymentSeq: verdict.deployment.sequence,
      world: soreSpot.world,
      at: verdict.deployment.at,
    });
    await settleForWorkItem(
      item.workItem.id,
      verdict.state === 'rolled_back' ? 'rollback' : 'lifecycle',
    );
    changed.push(item.workItem.key);
  }
  return changed;
}
