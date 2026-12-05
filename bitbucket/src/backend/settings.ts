/** Pairing from the workspace settings page. Only a workspace admin may pair or unpair. */
import api, { route } from '@forge/api';
import type { PairingView } from '../shared/api';
import { PlainError } from '../shared/api';
import { WORDS } from '../shared/words';
import { callBridge } from './bridgeClient';
import { readPairingState, removePairing, savePairing, toPairing } from './pairing';

interface Permissions {
  values?: Array<{ permission?: string }>;
}

/** The person on the settings page, as the platform names them. */
export interface Viewer {
  workspaceId: string;
  accountId?: string;
}

/**
 * Asked of Bitbucket by the app, each time, so no person has to grant the app access first.
 * Any doubt means no.
 */
export async function isWorkspaceAdmin({ workspaceId, accountId }: Viewer): Promise<boolean> {
  if (!accountId) return false;
  try {
    const response = await api
      .asApp()
      .requestBitbucket(
        route`/2.0/workspaces/${workspaceId}/permissions?q=user.account_id="${accountId}"`,
      );
    if (!response.ok) return false;
    const body = (await response.json()) as Permissions;
    return (body.values ?? []).some((value) => value.permission === 'owner');
  } catch {
    return false;
  }
}

export async function readPairingView(viewer: Viewer): Promise<PairingView> {
  const [state, canEdit] = await Promise.all([readPairingState(), isWorkspaceAdmin(viewer)]);
  return { paired: Boolean(state), savedAt: state?.savedAt, host: state?.host, canEdit };
}

async function requireAdmin(viewer: Viewer): Promise<void> {
  if (!(await isWorkspaceAdmin(viewer))) throw new PlainError(WORDS.adminOnly);
}

/** Saved only once Sore Spot answers a signed ping: a wrong address or secret is said now. */
export async function pair(viewer: Viewer, url: string, secret: string): Promise<PairingView> {
  await requireAdmin(viewer);
  const pairing = toPairing(url, secret);
  try {
    await callBridge(pairing, { kind: 'ping' });
  } catch (error) {
    const why = error instanceof Error ? error.message : '';
    throw new PlainError(`Sore Spot did not answer. ${why} Check the address and secret.`);
  }
  await savePairing(pairing);
  return readPairingView(viewer);
}

export async function unpair(viewer: Viewer): Promise<PairingView> {
  await requireAdmin(viewer);
  await removePairing();
  return readPairingView(viewer);
}
