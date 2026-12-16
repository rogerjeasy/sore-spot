/**
 * The bridge's public address: the only one Sore Spot has (architecture, 10.8, option B).
 * It accepts a signed, fresh request it has not seen before, and nothing else, and says no
 * more than it must.
 *
 * Trust boundary: a valid signature proves the request came from whoever holds the pairing
 * secret: the Bitbucket companion, or a GitHub repository's workflow that keeps it as a
 * secret. What the body says of a person is the companion's word:
 * it is kept only when Jira knows the account as an active person, and even then Sore Spot
 * reads nothing as that person (see Signed in shared/bridge/protocol.ts).
 */
import type { WebTriggerRequest, WebTriggerResponse } from '@forge/api';
import { kvs } from '@forge/kvs';
import type { BridgeReply, BridgeRequest } from '../../shared/bridge/protocol';
import { BridgeRequestError, parseBridgeRequest } from '../../shared/bridge/protocol';
import {
  BRIDGE_HEADER,
  isSignedBridgeBody,
  REMEMBER_FOR_SECONDS,
  replayKey,
} from '../../shared/bridge/signature';
import { setClock } from '../clock';
import { readBridgeSecret } from '../services/bridgePairing';
import { answerPullRequest, checkPullRequest } from '../services/pullRequestCheck';
import { receivePipelineDeployment } from '../services/pipelineDeployment';
import { receivePullRequestFiles } from '../services/pullRequestFiles';
import { UserError } from '../services/workItems';
import { knownPerson } from './requesters';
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

/**
 * True the first time a signature is seen. The signature is written only if it is absent, so
 * two copies racing each other cannot both pass; it is forgotten once its request is stale.
 */
export async function isFirstSight(signature: string): Promise<boolean> {
  const key = replayKey(signature);
  try {
    await kvs.set(key, Date.now(), {
      keyPolicy: 'FAIL_IF_EXISTS',
      ttl: { value: REMEMBER_FOR_SECONDS, unit: 'SECONDS' },
    });
    return true;
  } catch (error) {
    if ((await kvs.get(key)) !== undefined) return false;
    throw error;
  }
}

async function handle(request: BridgeRequest): Promise<BridgeReply> {
  if (request.kind === 'ping') return { kind: 'ping', ok: true };
  await ensureReady();
  await setClock();
  // A merged pull request's files: the app acts, and no person stands behind the request.
  if (request.kind === 'fix_files') return receivePullRequestFiles(request);
  // A pipeline's deployment: the pipeline's word, labelled as its report.
  if (request.kind === 'deployment') return receivePipelineDeployment(request);
  const by = await knownPerson(request.accountId);
  const vouched = { ...request, accountId: by.accountId };
  return vouched.kind === 'check' ? checkPullRequest(vouched, by) : answerPullRequest(vouched, by);
}

export async function bridge(request: WebTriggerRequest): Promise<WebTriggerResponse> {
  if (request.method !== 'POST') return respond(405, { error: 'Only POST is accepted.' });
  // One answer for a missing pairing and a bad signature: the address reveals nothing.
  if (!(await isTrusted(request))) return respond(401, { error: 'Not a signed request.' });
  try {
    const signature = headerOf(request, BRIDGE_HEADER.signature) ?? '';
    if (!(await isFirstSight(signature)))
      return respond(409, { error: 'This request was already received.' });
    return respond(200, await handle(parseBridgeRequest(request.body ?? '')));
  } catch (error) {
    if (error instanceof BridgeRequestError || error instanceof UserError)
      return respond(400, { error: error.message });
    console.error('bridge request failed', error instanceof Error ? error.message : error);
    return respond(500, { error: 'Sore Spot could not check.' });
  }
}
