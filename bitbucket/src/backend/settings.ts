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

/** Asked of Bitbucket as the person, each time. Any doubt means no. */
export async function isWorkspaceAdmin(workspaceId: string): Promise<boolean> {
  try {
    const response = await api
      .asUser()
      .requestBitbucket(route`/2.0/user/permissions/workspaces?q=workspace.uuid="${workspaceId}"`);
    if (!response.ok) return false;
    const body = (await response.json()) as Permissions;
    return (body.values ?? []).some((value) => value.permission === 'owner');
  } catch {
    return false;
  }
}

export async function readPairingView(workspaceId: string): Promise<PairingView> {
  const [state, canEdit] = await Promise.all([readPairingState(), isWorkspaceAdmin(workspaceId)]);
  return { paired: Boolean(state), savedAt: state?.savedAt, host: state?.host, canEdit };
}

async function requireAdmin(workspaceId: string): Promise<void> {
  if (!(await isWorkspaceAdmin(workspaceId))) throw new PlainError(WORDS.adminOnly);
}

/** Saved only once Sore Spot answers a signed ping: a wrong address or secret is said now. */
export async function pair(workspaceId: string, url: string, secret: string): Promise<PairingView> {
  await requireAdmin(workspaceId);
  const pairing = toPairing(url, secret);
  try {
    await callBridge(pairing, { kind: 'ping' });
  } catch (error) {
    const why = error instanceof Error ? error.message : '';
    throw new PlainError(`Sore Spot did not answer. ${why} Check the address and secret.`);
  }
  await savePairing(pairing);
  return readPairingView(workspaceId);
}

export async function unpair(workspaceId: string): Promise<PairingView> {
  await requireAdmin(workspaceId);
  await removePairing();
  return readPairingView(workspaceId);
}
