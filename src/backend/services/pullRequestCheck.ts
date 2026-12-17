/**
 * The check, called from a pull request through the bridge. It is the same check as every
 * other surface. The bridge carries no viewer, so the app reads and every limited sore spot
 * takes its restricted form, whoever opened the pull request (architecture, 10.8). Where the
 * pairing says the repository is public, every sore spot does: anyone may read its comments.
 */
import type {
  BridgeAnswerRequest,
  BridgeCheckReply,
  BridgeCheckRequest,
} from '../../shared/bridge/protocol';
import { toBridgeReply } from '../../shared/bridge/reply';
import type { Actor } from '../../shared/domain';
import type { Requester } from '../requester';
import { readSettings } from '../store/support/settings';
import { giveAnswer } from './answers';
import { check } from './check';
import { reportRename } from './renames';

const READERS = ['app'] as const;

const personOf = (accountId?: string, externalId?: string): Actor => ({
  kind: 'person',
  accountId,
  externalId,
});

/**
 * Who made the change: a coding agent when the companion says so (a Co-authored-by trailer
 * naming one, or the label "agent"), so that "hands off" holds at the merge; else a person.
 */
const actorOf = (change: Change): Actor => ({
  ...personOf(change.accountId, change.externalId),
  ...(change.byAgent === true ? { kind: 'agent' as const } : {}),
});

/** "acme/app#12": the pull request an answer is given for, and a check is from. */
const pullRequestOf = (change: { repository: string; pullRequest?: number }) =>
  change.pullRequest ? `${change.repository}#${change.pullRequest}` : undefined;

/** `externalId`: a code host's user who is not an Atlassian account, counted by a hash only. */
type Change = Pick<
  BridgeCheckRequest,
  | 'repository'
  | 'paths'
  | 'workItemKey'
  | 'accountId'
  | 'pullRequest'
  | 'headSha'
  | 'byAgent'
  | 'batches'
  | 'batch'
> & {
  externalId?: string;
};

/** Where the check's reply is written: a public repository's pull request is read by anyone. */
export interface Where {
  publicRepository: boolean;
}

/**
 * Where the answer is given in Jira: the work item, whose Sore Spot panel takes it. Never on a
 * public repository's pull request: the site's address is not for anyone who reads it.
 */
async function workItemLink(key: string | undefined, where: Where): Promise<string | undefined> {
  if (where.publicRepository) return undefined;
  const { baseUrl } = (await readSettings()).site;
  return key && baseUrl.startsWith('https://') ? `${baseUrl}/browse/${key}` : undefined;
}

async function checkChange(change: Change, where: Where): Promise<BridgeCheckReply> {
  const result = await check({
    actor: actorOf(change),
    surface: 'pull_request',
    workItemKey: change.workItemKey,
    repository: change.repository,
    paths: change.paths,
    readers: READERS,
    publicOnly: true,
    publicRepository: where.publicRepository,
    ...(pullRequestOf(change) ? { pullRequest: pullRequestOf(change) } : {}),
    ...(change.headSha ? { headSha: change.headSha } : {}),
    ...(change.batches === 1 ? { wholeChange: true } : {}),
    ...(change.batches && change.batches > 1 && change.batch
      ? { batch: { index: change.batch, count: change.batches } }
      : {}),
    ...(change.byAgent === 'unknown' ? { maybeAgent: true } : {}),
  });
  const reply = toBridgeReply(result, where);
  return { ...reply, workItemLink: await workItemLink(reply.workItemKey, where) };
}

/** A rename in a pull request is only ever a proposal: the owner confirms it at review. */
async function proposeRenames(request: BridgeCheckRequest, by: Requester): Promise<void> {
  for (const rename of request.renames)
    await reportRename({ ...rename, repository: request.repository }, by);
}

export async function checkPullRequest(
  request: BridgeCheckRequest & { externalId?: string },
  by: Requester,
  where: Where,
): Promise<BridgeCheckReply> {
  await proposeRenames(request, by);
  return checkChange(request, where);
}

/** A person answers on the pull request; the merge check reads the new result. */
export async function answerPullRequest(
  request: BridgeAnswerRequest,
  by: Requester,
  where: Where,
): Promise<BridgeCheckReply> {
  await giveAnswer({
    soreSpotId: request.soreSpotId,
    workItemKey: request.workItemKey,
    kind: request.answer,
    line: request.reason,
    actor: personOf(request.accountId),
    by,
    surface: 'pull_request',
    readers: READERS,
    covers: request.covers,
    // The card must have shown everything this pull request's files match.
    changePlaces: { repository: request.repository, paths: request.paths },
    ...(pullRequestOf(request) ? { pullRequest: pullRequestOf(request) } : {}),
    ...(request.headSha ? { headSha: request.headSha } : {}),
  });
  return checkChange(request, where);
}
