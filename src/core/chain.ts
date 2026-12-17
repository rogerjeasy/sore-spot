/**
 * Evidence E2 (architecture, section 7.4): the Teamwork Graph shows a production deployment
 * for a follow-up. The graph answers for the person who looks, so it can only hide rows; a
 * deployment the backend saw is a true record. Here is the rule that reads one.
 */
import type { ChainDeployment } from '../shared/views/chain';

export type GraphVerdict = { state: 'successful' | 'rolled_back'; deployment: ChainDeployment };

const at = (deployment: ChainDeployment): number => new Date(deployment.at ?? 0).getTime();

/**
 * The newest production deployment that settled one way or the other. A failed or pending
 * one says nothing about whether the code is live.
 */
export function productionVerdict(
  deployments: readonly ChainDeployment[],
): GraphVerdict | undefined {
  const settled = deployments
    .filter((deployment) => deployment.environmentType === 'production')
    .filter((deployment) => deployment.state === 'successful' || deployment.state === 'rolled_back')
    .sort((a, b) => at(b) - at(a));
  const newest = settled[0];
  if (!newest) return undefined;
  return { state: newest.state as GraphVerdict['state'], deployment: newest };
}

/** The latest evidence Sore Spot holds for a follow-up, as far as the graph's rule needs it. */
export interface HeldEvidence {
  kind: string;
  state: string;
  deploymentSeq?: number;
}

/** Records Sore Spot writes into Jira itself: the test pipeline's (E3) and a pipeline's report (E6). */
const OWN_RECORDS: ReadonlySet<string> = new Set(['E3', 'E6']);

/**
 * Does the graph's verdict tell Sore Spot something new? The graph also shows the deployment
 * records Sore Spot wrote itself. Read back, such a record is the same deployment, not new
 * evidence: kept as E2, with Jira's later date, it would sit over the pipeline's own report,
 * and that pipeline's rollback would then be refused.
 */
export function graphAddsEvidence(verdict: GraphVerdict, latest: HeldEvidence | undefined) {
  if (!latest) return true;
  const sameDeployment =
    latest.state === verdict.state && latest.deploymentSeq === verdict.deployment.sequence;
  if (OWN_RECORDS.has(latest.kind)) return !sameDeployment;
  return latest.kind !== 'E2' || !sameDeployment;
}
