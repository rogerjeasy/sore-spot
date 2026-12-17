/**
 * Pairing Sore Spot with a code host (architecture, 10.8, option B). A Jira admin pairs a named
 * scope, one GitHub repository or one Bitbucket workspace, and gets a secret shown once, good
 * for that scope only: whoever can push to one repository cannot speak for another, and each
 * pairing is renewed or removed alone. Secrets are kept encrypted.
 *
 * The site-wide secret paired before scopes existed keeps working, for every code host, until
 * an admin removes it. No new one is made: every new pairing is scoped.
 *
 * A GitHub pairing may also hold a deployment secret. The check runs on every pull request, so
 * every branch's workflow holds the check's secret; a deployment secret kept as a secret of a
 * protected environment is not. Once a pairing has one, only it reports a deployment, and it
 * reports nothing else. A pairing without one reports deployments with its one secret, as before.
 */
import { randomBytes } from 'node:crypto';
import { webTrigger } from '@forge/api';
import { kvs } from '@forge/kvs';
import type { CodeHost, Scope } from '../../shared/bridge/scope';
import {
  addressFor,
  CODE_HOSTS,
  isInScope,
  normaliseScope,
  PAIRING_ID,
  SCOPE_HINT,
} from '../../shared/bridge/scope';
import { newBridgeSecret } from '../../shared/bridge/signature';
import type {
  BridgeDeployPairing,
  BridgePairing,
  BridgeView,
  ScopedPairingView,
} from '../../shared/views/bridge';
import { isJiraAdmin } from '../jira/viewerReader';
import type { Requester } from '../requester';
import { changePairings } from './bridgePairingLock';
import {
  deploySecretKeyOf,
  readScoped,
  readShared,
  secretKeyOf,
  SHARED_SECRET_KEY,
  SHARED_STATE_KEY,
  writeScoped,
} from './bridgePairingStore';
import { UserError } from './workItems';

export const BRIDGE_TRIGGER = 'sore-spot-bridge';
/** Enough for a team's repositories; past it, a workspace pairing covers many at once. */
export const MAX_PAIRINGS = 100;
export const SHARED_PAIRING = 'shared';

/**
 * Which pairing signed a request: the site-wide one, or a scoped one with what it may name.
 * deploySecret, for a scoped pairing that has a deployment secret: "signed" when that secret
 * signed this request, "kept" when the pairing's other secret did.
 */
export type Signer =
  { kind: 'shared' } | ({ kind: 'scoped'; id: string; deploySecret?: 'signed' | 'kept' } & Scope);

export interface Candidate {
  signer: Signer;
  secret: string;
}

export const isBridgePaired = async (): Promise<boolean> =>
  Boolean(await readShared()) || (await readScoped()).length > 0;

async function scopedCandidates(pairing: ScopedPairingView): Promise<Candidate[]> {
  const { id, host, scope } = pairing;
  const [secret, deploySecret] = await Promise.all([
    kvs.getSecret<string>(secretKeyOf(id)),
    pairing.deploySecretAt ? kvs.getSecret<string>(deploySecretKeyOf(id)) : undefined,
  ]);
  // The recorded policy decides, not whether the secret could be read: a deployment secret
  // that is missing refuses deployments, and never lets the check's secret report one.
  const held = pairing.deploySecretAt ? { deploySecret: 'kept' as const } : {};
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

/**
 * True when a GitHub pairing for this repository has a deployment secret: then only that secret
 * reports its deployments, whichever secret signed the request, the old shared one included.
 */
export async function hasDeploySecretFor(repository: string): Promise<boolean> {
  const pairings = await readScoped();
  return pairings.some(
    (pairing) => pairing.deploySecretAt !== undefined && isInScope(pairing, repository, 'github'),
  );
}

/** A pairing made before the setting existed is taken as public: the safe default. */
const isPublic = (pairing: { publicRepository?: boolean }): boolean =>
  pairing.publicRepository !== false;

/**
 * Only a pairing for exactly one repository, a GitHub one, can be said not to be public. The
 * site-wide secret and a Bitbucket workspace cover many repositories, some perhaps public, so
 * one setting cannot speak for all of them: they always send the restricted form.
 */
const mayBePrivate = (pairing: Scope): boolean => pairing.host === 'github';

/** As the Settings page shows it: a pairing that cannot be private is always public. */
const shownPublic = (pairing: ScopedPairingView): boolean =>
  !mayBePrivate(pairing) || isPublic(pairing);

/**
 * Whether the reply to this request is written where the public reads, as a public repository's
 * pull request is. Private only for a GitHub pairing an admin said is not public, and only for
 * the very repository it is paired with. Anything else, a failed read included, is public: then
 * every card takes its restricted form on the bridge.
 */
export async function isPublicSigner(signer: Signer, repository: string): Promise<boolean> {
  if (signer.kind === 'shared' || !mayBePrivate(signer)) return true;
  try {
    const pairing = (await readScoped()).find((each) => each.id === signer.id);
    if (!pairing || isPublic(pairing)) return true;
    return !isInScope(pairing, repository, 'github');
  } catch {
    return true;
  }
}

export async function readBridge(): Promise<BridgeView> {
  const [shared, pairings, canEdit] = await Promise.all([
    readShared(),
    readScoped(),
    isJiraAdmin(),
  ]);
  return {
    paired: Boolean(shared) || pairings.length > 0,
    shared: shared
      ? { pairedAt: shared.pairedAt, pairedBy: shared.pairedBy, publicRepository: true }
      : undefined,
    pairings: pairings.map((pairing) => ({ ...pairing, publicRepository: shownPublic(pairing) })),
    canEdit,
  };
}

async function requireAdmin(): Promise<void> {
  if (!(await isJiraAdmin()))
    throw new UserError('Only a Jira admin can pair the pull request check.');
}

function readScope(host: unknown, scope: unknown): Scope {
  const known = CODE_HOSTS.find((each) => each === host);
  if (!known) throw new UserError('Choose GitHub or Bitbucket.');
  const normal = normaliseScope(known, typeof scope === 'string' ? scope : '');
  if (!normal) throw new UserError(SCOPE_HINT[known]);
  return { host: known, scope: normal };
}

const newPairingId = (): string => randomBytes(8).toString('hex');

/**
 * Pairs one scope, and shows its secret once. Pairing a scope already paired renews its
 * secret and keeps its address, so only the secret changes where it is kept.
 */
export async function pairBridge(
  wanted: { host: CodeHost; scope: string },
  by: Requester,
): Promise<BridgePairing> {
  await requireAdmin();
  const { host, scope } = readScope(wanted.host, wanted.scope);
  const { made, secret } = await changePairings(() => savePairing(host, scope, by));
  const url = addressFor(await webTrigger.getUrl(BRIDGE_TRIGGER), made.id);
  return { ...(await readBridge()), made, url, secret };
}

async function savePairing(host: CodeHost, scope: string, by: Requester) {
  const pairings = await readScoped();
  const earlier = pairings.find((each) => each.host === host && each.scope === scope);
  if (!earlier && pairings.length >= MAX_PAIRINGS)
    throw new UserError(
      `At most ${MAX_PAIRINGS} code hosts can be paired. Remove one, or pair a Bitbucket workspace for many repositories.`,
    );
  const made: ScopedPairingView = {
    id: earlier?.id ?? newPairingId(),
    host,
    scope,
    pairedAt: new Date().toISOString(),
    pairedBy: by.name,
    // A new pairing is taken to be public until an admin says otherwise; a renewal keeps it.
    publicRepository: earlier ? shownPublic(earlier) : true,
    // Renewing the check's secret leaves the deployment secret where it is kept.
    ...(earlier?.deploySecretAt
      ? { deploySecretAt: earlier.deploySecretAt, deploySecretBy: earlier.deploySecretBy }
      : {}),
  };
  const secret = newBridgeSecret();
  await kvs.setSecret(secretKeyOf(made.id), secret);
  await writeScoped([...pairings.filter((each) => each.id !== made.id), made]);
  return { made, secret };
}

/**
 * Makes a deployment secret for one GitHub repository's pairing, or a new one in its place, and
 * shows it once. From then on a deployment signed with the check's secret is refused.
 */
export async function issueDeploySecret(id: string, by: Requester): Promise<BridgeDeployPairing> {
  await requireAdmin();
  const { made, deploySecret } = await changePairings(async () => {
    const pairings = await readScoped();
    const pairing = pairings.find((each) => each.id === id);
    if (!pairing) throw new UserError('This pairing was already removed.');
    if (pairing.host !== 'github')
      throw new UserError(
        'Only a GitHub repository reports deployments, so only its pairing takes a deployment secret.',
      );
    const secret = newBridgeSecret();
    await kvs.setSecret(deploySecretKeyOf(id), secret);
    const changed: ScopedPairingView = {
      ...pairing,
      deploySecretAt: new Date().toISOString(),
      deploySecretBy: by.name,
    };
    await writeScoped(pairings.map((each) => (each.id === id ? changed : each)));
    return { made: changed, deploySecret: secret };
  });
  const url = addressFor(await webTrigger.getUrl(BRIDGE_TRIGGER), made.id);
  return { ...(await readBridge()), made, url, deploySecret };
}

/**
 * Removes one pairing, or the site-wide one. A removed pairing's requests are refused at once,
 * and the companion passes and says so.
 */
export async function unpairBridge(id: string): Promise<BridgeView> {
  await requireAdmin();
  if (id === SHARED_PAIRING) {
    await Promise.all([kvs.deleteSecret(SHARED_SECRET_KEY), kvs.delete(SHARED_STATE_KEY)]);
    return readBridge();
  }
  await changePairings(async () => {
    const pairings = await readScoped();
    if (!pairings.some((each) => each.id === id))
      throw new UserError('This pairing was already removed.');
    // The pairing goes first: a removal that fails half way leaves only secrets nothing reaches.
    await writeScoped(pairings.filter((each) => each.id !== id));
    await kvs.deleteSecret(secretKeyOf(id));
    await kvs.deleteSecret(deploySecretKeyOf(id));
  });
  return readBridge();
}

/**
 * Says whether a GitHub repository's pairing is public. The site-wide pairing and a Bitbucket
 * workspace cover many repositories: they stay public, and saying otherwise is refused.
 */
export async function setBridgePublic(id: string, publicRepository: boolean): Promise<BridgeView> {
  await requireAdmin();
  await changePairings(async () => {
    const pairings = await readScoped();
    const pairing = pairings.find((each) => each.id === id);
    if (!pairing && id !== SHARED_PAIRING) throw new UserError('This pairing was already removed.');
    if (!pairing || !mayBePrivate(pairing)) {
      if (publicRepository) return;
      throw new UserError(
        'This pairing covers many repositories, and some may be public, so its pull requests show only the incident and whom to ask. Pair one GitHub repository to show its cards in full.',
      );
    }
    await writeScoped(
      pairings.map((each) => (each.id === id ? { ...each, publicRepository } : each)),
    );
  });
  return readBridge();
}
