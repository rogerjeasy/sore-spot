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
import type { BridgeCheckRequest, BridgeReply, BridgeRequest } from '../../shared/bridge/protocol';
import { BridgeRequestError, parseBridgeRequest } from '../../shared/bridge/protocol';
import type { CodeHost } from '../../shared/bridge/scope';
import { asCodeHost, PAIRING_PARAMETER } from '../../shared/bridge/scope';
import {
  BRIDGE_HEADER,
  isSignedBridgeBody,
  REMEMBER_FOR_SECONDS,
  replayKey,
} from '../../shared/bridge/signature';
import { setClock } from '../clock';
import type { Signer } from '../services/bridgePairing';
import { candidateSigners, isPublicSigner } from '../services/bridgePairing';
import type { ScopeBinding } from '../services/bridgeScope';
import {
  requireDeploySigner,
  requireInScope,
  requireSoreSpotInScope,
  takesAccountId,
} from '../services/bridgeScope';
import { receiveBackfill, receiveBackfillKeys } from '../services/backfill';
import { receiveBackfillHits } from '../services/historyHits';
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

/**
 * The repository and code host a body names, read before the signature only to choose which
 * secrets to try, and after it to hold a scoped pairing to its own code host.
 */
function namedIn(body: string): { repository?: string; host?: CodeHost; login?: string } {
  try {
    const raw = JSON.parse(body) as { repository?: unknown; host?: unknown; login?: unknown };
    const repository = typeof raw.repository === 'string' ? raw.repository : undefined;
    const login = typeof raw.login === 'string' && LOGIN.test(raw.login) ? raw.login : undefined;
    return { repository, host: asCodeHost(raw.host), login };
  } catch {
    return {};
  }
}

/** A code host's user name: letters, digits, dots, dashes and underscores. */
const LOGIN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,98}$/;

/**
 * Someone the code host names who is not an Atlassian account, such as a GitHub login. Only a
 * salted hash of it is kept, to count distinct people; it is never shown. Without a login, the
 * person behind the pull request's work item stands for them, so that every pull request is
 * not counted as one and the same nobody.
 */
function outsideActor(
  request: BridgeCheckRequest,
  signer: Signer,
  named: { host?: CodeHost; login?: string },
): string | undefined {
  const host = signer.kind === 'scoped' ? signer.host : (named.host ?? 'code-host');
  if (named.login) return `${host}:${named.login}`;
  if (!request.workItemKey) return undefined;
  return `${host}:${request.repository.trim().toLowerCase()}#${request.workItemKey}`;
}

async function checkFor(
  request: BridgeCheckRequest,
  signer: Signer,
  named: { host?: CodeHost; login?: string },
  where: { publicRepository: boolean },
): Promise<BridgeReply> {
  // The account id the body names is replaced by the one Jira vouches for, or by none.
  const by = await knownPerson(takesAccountId(signer) ? request.accountId : undefined);
  const externalId = by.accountId ? undefined : outsideActor(request, signer, named);
  return checkPullRequest({ ...request, accountId: by.accountId, externalId }, by, where);
}

/** The pairing that signed the request, or undefined when none did. */
async function signerOf(request: WebTriggerRequest): Promise<Signer | undefined> {
  const body = request.body ?? '';
  const candidates = await candidateSigners({
    pairingId:
      headerOf(request, BRIDGE_HEADER.pairing) ?? request.queryParameters?.[PAIRING_PARAMETER]?.[0],
    ...namedIn(body),
  });
  const signed = {
    timestamp: headerOf(request, BRIDGE_HEADER.timestamp),
    signature: headerOf(request, BRIDGE_HEADER.signature),
    body,
  };
  return candidates.find((candidate) => isSignedBridgeBody(candidate.secret, signed))?.signer;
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

async function handle(
  request: BridgeRequest,
  signer: Signer,
  binding: ScopeBinding,
  named: { host?: CodeHost; login?: string },
): Promise<BridgeReply> {
  if (request.kind === 'ping') return { kind: 'ping', ok: true };
  await ensureReady();
  await setClock();
  // A merged pull request's files: the app acts, and no person stands behind the request.
  if (request.kind === 'fix_files') return receivePullRequestFiles(request, binding);
  // Past commits' files: proposed, exactly like a merged pull request's.
  if (request.kind === 'backfill') return receiveBackfill(request, binding);
  // Their keys first: which of them Sore Spot knows, so files are sent only for those.
  if (request.kind === 'backfill_keys') return receiveBackfillKeys(request, binding);
  // Then the past commits that changed those files: counted as hits, never as places.
  if (request.kind === 'backfill_hits') return receiveBackfillHits(request, binding);
  // A pipeline's deployment: the pipeline's word, labelled as its report.
  if (request.kind === 'deployment') return receivePipelineDeployment(request, binding);
  // A public repository's pull request is read by anyone: its cards say only whom to ask.
  const where = { publicRepository: await isPublicSigner(signer, request.repository) };
  if (request.kind === 'check') return checkFor(request, signer, named, where);
  // The account id the body names is replaced by the one Jira vouches for, or by none.
  const said = takesAccountId(signer) ? request.accountId : undefined;
  await requireSoreSpotInScope(request.soreSpotId, binding);
  const by = await answeringPerson(said, request.workItemKey);
  return answerPullRequest({ ...request, accountId: by.accountId }, by, where);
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
    const named = namedIn(request.body ?? '');
    const binding = requireInScope(signer, parsed, named.host);
    await requireDeploySigner(signer, parsed);
    return respond(200, await handle(parsed, signer, binding, named));
  } catch (error) {
    if (error instanceof BridgeRequestError || error instanceof UserError)
      return respond(400, { error: error.message });
    console.error('bridge request failed', error instanceof Error ? error.message : error);
    return respond(500, { error: 'Sore Spot could not check.' });
  }
}
