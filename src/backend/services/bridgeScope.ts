/**
 * What a scoped pairing may do, beyond signing: speak only as its own code host, send only the
 * requests that code host sends, name only its own repository, and act only on sore spots
 * whose approved places name that repository, or none. The site-wide secret, paired before
 * scopes existed, still speaks for any repository and sends any request, but each request is
 * bound to the repository it names, as a scoped pairing's is, and it never names a person.
 */
import type { BridgeRequest } from '../../shared/bridge/protocol';
import { BridgeRequestError } from '../../shared/bridge/protocol';
import type { CodeHost } from '../../shared/bridge/scope';
import { isInScope, isKindOf, SCOPE_WORDS } from '../../shared/bridge/scope';
import { repositoryVerdict } from '../../core/pipelineReport';
import { listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import type { Signer } from './bridgePairing';
import { hasDeploySecretFor } from './bridgePairing';

/**
 * The repository a request is bound to: the one it names. Undefined only for a ping.
 * singleRepository: the pairing that signed it is for exactly that repository, a GitHub one.
 * Only then may a place that names a repository by its name alone be taken as this one.
 */
export type ScopeBinding = { repository: string; singleRepository: boolean } | undefined;

const KIND_WORDS: Record<string, string> = {
  check: 'a check',
  answer: 'an answer',
  fix_files: 'a merged pull request’s files',
  backfill: 'past commits’ files',
  backfill_keys: 'past commits’ keys',
  backfill_hits: 'past commits’ hits',
  deployment: 'a deployment',
};

const refuse = (signer: Signer & { kind: 'scoped' }, what: string): never => {
  throw new BridgeRequestError(
    `This pairing is for the ${SCOPE_WORDS[signer.host]} ${signer.scope} only, and ${what}. Pair it in Jira, under Sore Spot → Settings.`,
  );
};

/**
 * A pairing with a deployment secret: that secret reports deployments and nothing else, and a
 * deployment signed with the check's secret, which every branch's workflow holds, is refused.
 */
function requireRightSecret(signer: Signer & { kind: 'scoped' }, kind: BridgeRequest['kind']) {
  if (signer.deploySecret === 'signed' && kind !== 'deployment')
    throw new BridgeRequestError(
      `This is the deployment secret of the ${SCOPE_WORDS[signer.host]} ${signer.scope}: it reports deployments only. Sign ${KIND_WORDS[kind] ?? 'this request'} with the pairing's own secret.`,
    );
  if (signer.deploySecret === 'required' && kind === 'deployment')
    throw new BridgeRequestError(
      `The pairing of the ${SCOPE_WORDS[signer.host]} ${signer.scope} reports deployments only with a deployment secret of its own, and none is made yet. In Jira, under Sore Spot → Settings, make one, and set bridge-secret in the deploy job to it.`,
    );
  if (signer.deploySecret === 'kept' && kind === 'deployment')
    throw new BridgeRequestError(
      `The pairing of the ${SCOPE_WORDS[signer.host]} ${signer.scope} has a deployment secret of its own: a deployment signed with the secret the checks use is refused. In the deploy job, set bridge-secret to the deployment secret, kept as a secret of the protected production environment.`,
    );
}

/** Refuses what a scoped secret may not say. Returns what its request is bound to. */
export function requireInScope(
  signer: Signer,
  request: BridgeRequest,
  declaredHost?: CodeHost,
): ScopeBinding {
  if (request.kind === 'ping') return undefined;
  // The site-wide secret may name any repository; what it says is held to the one it names.
  if (signer.kind === 'shared') return { repository: request.repository, singleRepository: false };
  if (declaredHost && declaredHost !== signer.host)
    refuse(signer, `the request says it comes from ${declaredHost}`);
  if (!isKindOf(signer.host, request.kind))
    refuse(signer, `${SCOPE_WORDS[signer.host]} pairings do not send ${KIND_WORDS[request.kind]}`);
  if (!isInScope(signer, request.repository, declaredHost ?? signer.host))
    refuse(signer, `the request names ${request.repository}`);
  requireRightSecret(signer, request.kind);
  // A GitHub pairing is one repository; a Bitbucket workspace holds many.
  return { repository: request.repository, singleRepository: signer.host === 'github' };
}

/**
 * The old shared secret speaks for every repository, so it could report a deployment past a
 * pairing's deployment secret: refused for a repository whose pairing has one, whatever pairing
 * or code host the request names.
 */
export async function requireDeploySigner(signer: Signer, request: BridgeRequest): Promise<void> {
  if (signer.kind !== 'shared' || request.kind !== 'deployment') return;
  if (!(await hasDeploySecretFor(request.repository))) return;
  throw new BridgeRequestError(
    `The pairing of the GitHub repository ${request.repository.trim().toLowerCase()} reports deployments only with a deployment secret of its own: a deployment signed with the shared secret is refused. In the deploy job, set bridge-secret to the deployment secret.`,
  );
}

/**
 * Only a Bitbucket workspace's pairing may name a person. A GitHub workflow can write any
 * account id, and a GitHub account is not an Atlassian one. The site-wide secret is shared by
 * every repository that holds it, so any of them could write any account id: it names nobody,
 * and an answer sent with it is refused and given in Jira instead.
 */
export const takesAccountId = (signer: Signer): boolean =>
  signer.kind === 'scoped' && signer.host === 'bitbucket';

/** The sore spots a bound request may act on: none whose places name another repository. */
export async function soreSpotsInScope<T extends { id: string }>(
  soreSpots: readonly T[],
  binding: ScopeBinding,
): Promise<T[]> {
  if (!binding || soreSpots.length === 0) return [...soreSpots];
  const places = await listEntriesOf(soreSpots.map((soreSpot) => soreSpot.id));
  return soreSpots.filter(
    (soreSpot) =>
      repositoryVerdict(
        places.filter((place) => place.soreSpotId === soreSpot.id),
        binding.repository,
        binding.singleRepository,
      ) !== 'other',
  );
}

/** An answer from a bound request: only for a sore spot of its own repository. */
export async function requireSoreSpotInScope(
  soreSpotId: string,
  binding: ScopeBinding,
): Promise<void> {
  if (!binding) return;
  const soreSpot = await findSoreSpot(soreSpotId);
  // One that no longer exists is said by the answer itself.
  if (!soreSpot || (await soreSpotsInScope([soreSpot], binding)).length > 0) return;
  throw new BridgeRequestError(
    `This sore spot's files are in another repository than ${binding.repository}, so this pairing cannot answer for it. Answer in Jira.`,
  );
}
