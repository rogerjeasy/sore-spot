/**
 * Pairing Sore Spot with a code host (architecture, 10.8, option B). A Jira admin pairs a named
 * scope, one GitHub repository or one Bitbucket workspace, and gets a secret shown once, good
 * for that scope only: whoever can push to one repository cannot speak for another, and each
 * pairing is renewed or removed alone. Secrets are kept encrypted.
 *
 * The site-wide secret paired before scopes existed keeps working, for every code host, until
 * an admin removes it. No new one is made: every new pairing is scoped.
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
import type { BridgePairing, BridgeView, ScopedPairingView } from '../../shared/views/bridge';
import { isJiraAdmin } from '../jira/viewerReader';
import type { Requester } from '../requester';
import { UserError } from './workItems';

export const BRIDGE_TRIGGER = 'sore-spot-bridge';
/** The site-wide pairing, as it was kept before scopes: never renamed, so it keeps working. */
const SHARED_SECRET_KEY = 'bridge-secret';
const SHARED_STATE_KEY = 'bridge-pairing';
const PAIRINGS_KEY = 'bridge-pairings';
const secretKeyOf = (id: string): string => `bridge-secret:${id}`;
/** Enough for a team's repositories; past it, a workspace pairing covers many at once. */
export const MAX_PAIRINGS = 100;
export const SHARED_PAIRING = 'shared';

interface PairingState {
  pairedAt: string;
  pairedBy?: string;
  publicRepository?: boolean;
}

interface Pairings {
  pairings: ScopedPairingView[];
}

/** Which pairing signed a request: the site-wide one, or a scoped one with what it may name. */
export type Signer = { kind: 'shared' } | ({ kind: 'scoped'; id: string } & Scope);

export interface Candidate {
  signer: Signer;
  secret: string;
}

const readShared = (): Promise<PairingState | undefined> => kvs.get<PairingState>(SHARED_STATE_KEY);

const readScoped = async (): Promise<ScopedPairingView[]> =>
  (await kvs.get<Pairings>(PAIRINGS_KEY))?.pairings ?? [];

const writeScoped = (pairings: ScopedPairingView[]): Promise<void> =>
  kvs.set(PAIRINGS_KEY, { pairings } satisfies Pairings);

export const isBridgePaired = async (): Promise<boolean> =>
  Boolean(await readShared()) || (await readScoped()).length > 0;

async function scopedCandidate(pairing: ScopedPairingView): Promise<Candidate | undefined> {
  const secret = await kvs.getSecret<string>(secretKeyOf(pairing.id));
  if (!secret) return undefined;
  const { id, host, scope } = pairing;
  return { signer: { kind: 'scoped', id, host, scope }, secret };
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
  const found = await Promise.all(picked.map(scopedCandidate));
  const shared = await kvs.getSecret<string>(SHARED_SECRET_KEY);
  return [
    ...found.filter((candidate) => candidate !== undefined),
    ...(shared ? [{ signer: { kind: 'shared' } as const, secret: shared }] : []),
  ];
}

/** A pairing made before the setting existed is taken as public: the safe default. */
const isPublic = (pairing: { publicRepository?: boolean }): boolean =>
  pairing.publicRepository !== false;

/**
 * Whether the pairing that signed a request writes where the public reads, as a public
 * repository's pull request does. Then every card takes its restricted form on the bridge.
 */
export async function isPublicSigner(signer: Signer): Promise<boolean> {
  if (signer.kind === 'shared') {
    const shared = await readShared();
    return shared ? isPublic(shared) : true;
  }
  const pairing = (await readScoped()).find((each) => each.id === signer.id);
  return pairing ? isPublic(pairing) : true;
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
      ? {
          pairedAt: shared.pairedAt,
          pairedBy: shared.pairedBy,
          publicRepository: isPublic(shared),
        }
      : undefined,
    pairings,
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
    publicRepository: earlier ? isPublic(earlier) : true,
  };
  const secret = newBridgeSecret();
  await kvs.setSecret(secretKeyOf(made.id), secret);
  await writeScoped([...pairings.filter((each) => each.id !== made.id), made]);
  const url = addressFor(await webTrigger.getUrl(BRIDGE_TRIGGER), made.id);
  return { ...(await readBridge()), made, url, secret };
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
  const pairings = await readScoped();
  if (!pairings.some((each) => each.id === id))
    throw new UserError('This pairing was already removed.');
  await kvs.deleteSecret(secretKeyOf(id));
  await writeScoped(pairings.filter((each) => each.id !== id));
  return readBridge();
}

/** Says whether a pairing's repository is public; "shared" is the site-wide pairing. */
export async function setBridgePublic(id: string, publicRepository: boolean): Promise<BridgeView> {
  await requireAdmin();
  if (id === SHARED_PAIRING) {
    const shared = await readShared();
    if (!shared) throw new UserError('This pairing was already removed.');
    await kvs.set(SHARED_STATE_KEY, { ...shared, publicRepository } satisfies PairingState);
    return readBridge();
  }
  const pairings = await readScoped();
  if (!pairings.some((each) => each.id === id))
    throw new UserError('This pairing was already removed.');
  await writeScoped(
    pairings.map((each) => (each.id === id ? { ...each, publicRepository } : each)),
  );
  return readBridge();
}
