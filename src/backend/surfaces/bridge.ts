/**
 * The bridge's public address: the only one Sore Spot has (architecture, 10.8, option B).
 * It accepts a signed, fresh request it has not seen before, and nothing else, and says no
 * more than it must.
 *
 * Trust boundary: a valid signature proves the request came from whoever holds a pairing's
 * secret: the Bitbucket companion of one workspace, or one GitHub repository's workflow. A
 * scoped secret speaks for its own scope only, so a request it signs that names another
 * repository is refused. What the body says of a person is the companion's word: it is kept
 * only when Jira knows the account as an active person, and an answer is recorded only when
 * Jira also says that person can see the work item; when Jira cannot be asked, nobody is
 * vouched for. Even then Sore Spot reads nothing as that person (see Signed in
 * shared/bridge/protocol.ts).
 */
import type { WebTriggerRequest, WebTriggerResponse } from '@forge/api';
import { kvs } from '@forge/kvs';
import type { BridgeReply, BridgeRequest } from '../../shared/bridge/protocol';
import { BridgeRequestError, parseBridgeRequest } from '../../shared/bridge/protocol';
import { isInScope, PAIRING_PARAMETER } from '../../shared/bridge/scope';
import {
  BRIDGE_HEADER,
  isSignedBridgeBody,
  REMEMBER_FOR_SECONDS,
  replayKey,
} from '../../shared/bridge/signature';
import { setClock } from '../clock';
import type { Signer } from '../services/bridgePairing';
import { candidateSigners } from '../services/bridgePairing';
import { answerPullRequest, checkPullRequest } from '../services/pullRequestCheck';
import { receivePipelineDeployment } from '../services/pipelineDeployment';
import { receivePullRequestFiles } from '../services/pullRequestFiles';
import { UserError } from '../services/workItems';
import { answeringPerson, knownPerson } from './requesters';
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

/** The repository a body names, read only to choose which secrets to try. */
function repositoryNamedIn(body: string): string | undefined {
  try {
    const repository = (JSON.parse(body) as { repository?: unknown }).repository;
    return typeof repository === 'string' ? repository : undefined;
  } catch {
    return undefined;
  }
}

/** The pairing that signed the request, or undefined when none did. */
async function signerOf(request: WebTriggerRequest): Promise<Signer | undefined> {
  const body = request.body ?? '';
  const candidates = await candidateSigners({
    pairingId:
      headerOf(request, BRIDGE_HEADER.pairing) ?? request.queryParameters?.[PAIRING_PARAMETER]?.[0],
    repository: repositoryNamedIn(body),
  });
  const signed = {
    timestamp: headerOf(request, BRIDGE_HEADER.timestamp),
    signature: headerOf(request, BRIDGE_HEADER.signature),
    body,
  };
  return candidates.find((candidate) => isSignedBridgeBody(candidate.secret, signed))?.signer;
}

/** A scoped secret speaks for its own repository or workspace, and nothing else. */
function requireInScope(signer: Signer, request: BridgeRequest): void {
  if (signer.kind === 'shared' || request.kind === 'ping') return;
  if (!isInScope(signer, request.repository))
    throw new BridgeRequestError(
      `This pairing is for ${signer.scope} only, and the request names ${request.repository}. Pair that repository in Jira, under Rules.`,
    );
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
  // The account id the body names is replaced by the one Jira vouches for, or by none.
  if (request.kind === 'check') {
    const by = await knownPerson(request.accountId);
    return checkPullRequest({ ...request, accountId: by.accountId }, by);
  }
  const by = await answeringPerson(request.accountId, request.workItemKey);
  return answerPullRequest({ ...request, accountId: by.accountId }, by);
}

export async function bridge(request: WebTriggerRequest): Promise<WebTriggerResponse> {
  if (request.method !== 'POST') return respond(405, { error: 'Only POST is accepted.' });
  // One answer for a missing pairing and a bad signature: the address reveals nothing.
  const signer = await signerOf(request);
  if (!signer) return respond(401, { error: 'Not a signed request.' });
  try {
    const signature = headerOf(request, BRIDGE_HEADER.signature) ?? '';
    if (!(await isFirstSight(signature)))
      return respond(409, { error: 'This request was already received.' });
    const parsed = parseBridgeRequest(request.body ?? '');
    requireInScope(signer, parsed);
    return respond(200, await handle(parsed));
  } catch (error) {
    if (error instanceof BridgeRequestError || error instanceof UserError)
      return respond(400, { error: error.message });
    console.error('bridge request failed', error instanceof Error ? error.message : error);
    return respond(500, { error: 'Sore Spot could not check.' });
  }
}
