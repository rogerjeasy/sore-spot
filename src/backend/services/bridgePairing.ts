/**
 * Pairing Sore Spot with its Bitbucket companion (architecture, 10.8, option B). A Jira admin
 * pairs; the secret is shown once and kept encrypted. Pairing again replaces it, so a
 * leaked secret is retired by pairing again.
 */
import { webTrigger } from '@forge/api';
import { kvs } from '@forge/kvs';
import { newBridgeSecret } from '../../shared/bridge/signature';
import type { BridgePairing, BridgeView } from '../../shared/views/bridge';
import { isJiraAdmin } from '../jira/viewerReader';
import type { Requester } from '../requester';
import { UserError } from './workItems';

export const BRIDGE_TRIGGER = 'sore-spot-bridge';
const SECRET_KEY = 'bridge-secret';
const STATE_KEY = 'bridge-pairing';

interface PairingState {
  pairedAt: string;
  pairedBy?: string;
}

export const readBridgeSecret = (): Promise<string | undefined> =>
  kvs.getSecret<string>(SECRET_KEY);

export const isBridgePaired = async (): Promise<boolean> =>
  Boolean(await kvs.get<PairingState>(STATE_KEY));

export async function readBridge(): Promise<BridgeView> {
  const [state, canEdit] = await Promise.all([kvs.get<PairingState>(STATE_KEY), isJiraAdmin()]);
  return { paired: Boolean(state), pairedAt: state?.pairedAt, pairedBy: state?.pairedBy, canEdit };
}

async function requireAdmin(): Promise<void> {
  if (!(await isJiraAdmin()))
    throw new UserError('Only a Jira admin can pair the pull request check.');
}

export async function pairBridge(by: Requester): Promise<BridgePairing> {
  await requireAdmin();
  const secret = newBridgeSecret();
  const state: PairingState = { pairedAt: new Date().toISOString(), pairedBy: by.name };
  await kvs.setSecret(SECRET_KEY, secret);
  await kvs.set(STATE_KEY, state);
  const url = await webTrigger.getUrl(BRIDGE_TRIGGER);
  return { paired: true, ...state, canEdit: true, url, secret };
}

/** Unpaired, every request to the bridge is refused, and the companion passes and says so. */
export async function unpairBridge(): Promise<BridgeView> {
  await requireAdmin();
  await Promise.all([kvs.deleteSecret(SECRET_KEY), kvs.delete(STATE_KEY)]);
  return readBridge();
}
