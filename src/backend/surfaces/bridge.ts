/**
 * The bridge's public address: the only one Sore Spot has (architecture, 10.8, option B).
 * It accepts a signed, fresh request and nothing else, and says no more than it must.
 */
import type { WebTriggerRequest, WebTriggerResponse } from '@forge/api';
import type { BridgeReply, BridgeRequest } from '../../shared/bridge/protocol';
import { BridgeRequestError, parseBridgeRequest } from '../../shared/bridge/protocol';
import { BRIDGE_HEADER, isSignedBridgeBody } from '../../shared/bridge/signature';
import { setClock } from '../clock';
import { readBridgeSecret } from '../services/bridgePairing';
import { answerPullRequest, checkPullRequest } from '../services/pullRequestCheck';
import { receivePullRequestFiles } from '../services/pullRequestFiles';
import { UserError } from '../services/workItems';
import { requesterOf } from './requesters';
import { ensureReady } from './setup';

const respond = (statusCode: number, body: object): WebTriggerResponse => ({
  statusCode,
  headers: { 'Content-Type': ['application/json'] },
  body: JSON.stringify(body),
});

function headerOf(request: WebTriggerRequest, name: string): string | undefined {
  const found = Object.entries(request.headers ?? {}).find(([key]) => key.toLowerCase() === name);
  return found?.[1]?.[0];
}

async function isTrusted(request: WebTriggerRequest): Promise<boolean> {
  const secret = await readBridgeSecret();
  if (!secret) return false;
  return isSignedBridgeBody(secret, {
    timestamp: headerOf(request, BRIDGE_HEADER.timestamp),
    signature: headerOf(request, BRIDGE_HEADER.signature),
    body: request.body ?? '',
  });
}

async function handle(request: BridgeRequest): Promise<BridgeReply> {
  if (request.kind === 'ping') return { kind: 'ping', ok: true };
  await ensureReady();
  await setClock();
  // A merged pull request's files: the app acts, and no person stands behind the request.
  if (request.kind === 'fix_files') return receivePullRequestFiles(request);
  const by = await requesterOf(request.accountId);
  return request.kind === 'check' ? checkPullRequest(request, by) : answerPullRequest(request, by);
}

export async function bridge(request: WebTriggerRequest): Promise<WebTriggerResponse> {
  if (request.method !== 'POST') return respond(405, { error: 'Only POST is accepted.' });
  // One answer for a missing pairing and a bad signature: the address reveals nothing.
  if (!(await isTrusted(request))) return respond(401, { error: 'Not a signed request.' });
  try {
    return respond(200, await handle(parseBridgeRequest(request.body ?? '')));
  } catch (error) {
    if (error instanceof BridgeRequestError || error instanceof UserError)
      return respond(400, { error: error.message });
    console.error('bridge request failed', error instanceof Error ? error.message : error);
    return respond(500, { error: 'Sore Spot could not check.' });
  }
}
