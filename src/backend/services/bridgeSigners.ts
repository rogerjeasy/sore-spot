/**
 * The secrets a bridge request may have been signed with, and what each may say: the site-wide
 * one, a pairing's own, and its deployment secret.
 */
import { kvs } from '@forge/kvs';
import type { CodeHost, Scope } from '../../shared/bridge/scope';
import { isInScope, PAIRING_ID } from '../../shared/bridge/scope';
import type { ScopedPairingView } from '../../shared/views/bridge';
import {
  deploySecretKeyOf,
  readScoped,
  secretKeyOf,
  SHARED_SECRET_KEY,
} from './bridgePairingStore';

/**
 * Which pairing signed a request: the site-wide one, or a scoped one with what it may name.
 * deploySecret, for a scoped pairing that has a deployment secret: "signed" when that secret
 * signed this request, "kept" when the pairing's other secret did, "required" when it has
 * none yet but may report deployments only with one.
 */
export type Signer =
  | { kind: 'shared' }
  | ({ kind: 'scoped'; id: string; deploySecret?: 'signed' | 'kept' | 'required' } & Scope);

export interface Candidate {
  signer: Signer;
  secret: string;
}

async function scopedCandidates(pairing: ScopedPairingView): Promise<Candidate[]> {
  const { id, host, scope } = pairing;
  const [secret, deploySecret] = await Promise.all([
    kvs.getSecret<string>(secretKeyOf(id)),
    pairing.deploySecretAt ? kvs.getSecret<string>(deploySecretKeyOf(id)) : undefined,
  ]);
  // The recorded policy decides, not whether the secret could be read: a deployment secret
  // that is missing refuses deployments, and never lets the check's secret report one.
  // A pairing made since deployments needed a secret of their own refuses one from the check's
  // secret even before that secret is made, unless an admin allowed it.
  const held = pairing.deploySecretAt
    ? { deploySecret: 'kept' as const }
    : pairing.checkSecretDeploys === false
      ? { deploySecret: 'required' as const }
      : {};
  return [
    ...(secret ? [{ signer: { kind: 'scoped' as const, id, host, scope, ...held }, secret }] : []),
    ...(deploySecret
      ? [
          {
            signer: { kind: 'scoped' as const, id, host, scope, deploySecret: 'signed' as const },
            secret: deploySecret,
          },
        ]
      : []),
  ];
}

/**
 * The secrets a request may have been signed with, most specific first: the pairing it names,
 * else the pairings whose scope holds the repository its body names, then the site-wide one.
 * What a request says only picks which secrets to try: the signature still decides.
 */
export async function candidateSigners(named: {
  pairingId?: string;
  repository?: string;
  host?: CodeHost;
}): Promise<Candidate[]> {
  const scoped = await readScoped();
  const { pairingId, repository, host } = named;
  const picked =
    pairingId && PAIRING_ID.test(pairingId)
      ? scoped.filter((pairing) => pairing.id === pairingId)
      : scoped.filter(
          (pairing) => repository !== undefined && isInScope(pairing, repository, host),
        );
  const found = (await Promise.all(picked.map(scopedCandidates))).flat();
  const shared = await kvs.getSecret<string>(SHARED_SECRET_KEY);
  return [...found, ...(shared ? [{ signer: { kind: 'shared' } as const, secret: shared }] : [])];
}
