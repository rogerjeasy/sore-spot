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
