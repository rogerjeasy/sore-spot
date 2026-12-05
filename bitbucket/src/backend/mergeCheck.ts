/**
 * The merge check. It passes when nothing is asked of the change, or what is asked is
 * answered. It fails open, and says so, whenever Sore Spot cannot be asked: a check that
 * blocks every merge when Jira is unreachable would be switched off by the next team.
 */
import type { BridgeCheckReply } from '../../../src/shared/bridge/protocol';
import { WORDS } from '../shared/words';
import { callBridge } from './bridgeClient';
import { readPairing } from './pairing';
import type { PullRequestRef } from './pullRequest';
import { readChange } from './pullRequest';

export interface MergeCheckEvent {
  workspace?: { uuid?: string };
  repository?: { uuid?: string };
  pullrequest?: { id?: number };
}

interface MergeCheckResult {
  success: boolean;
  message: string;
}

export function refOf(event: MergeCheckEvent): PullRequestRef {
  const ref = {
    workspaceId: event.workspace?.uuid ?? '',
    repositoryId: event.repository?.uuid ?? '',
    pullRequestId: Number(event.pullrequest?.id),
  };
  if (!ref.workspaceId || !ref.repositoryId || !Number.isInteger(ref.pullRequestId))
    throw new Error('The merge check named no pull request.');
  return ref;
}

/** The same request the card makes: the pull request's change, as its author's. */
export async function checkPullRequest(ref: PullRequestRef): Promise<BridgeCheckReply | undefined> {
  const pairing = await readPairing();
  if (!pairing) return undefined;
  const change = await readChange(ref);
  return callBridge<BridgeCheckReply>(pairing, {
    kind: 'check',
    repository: change.repository,
    paths: change.paths,
    renames: change.renames,
    workItemKey: change.workItemKey,
    accountId: change.authorAccountId,
  });
}

export async function mergeCheck(event: MergeCheckEvent): Promise<MergeCheckResult> {
  try {
    const reply = await checkPullRequest(refOf(event));
    if (!reply) return { success: true, message: WORDS.notPaired };
    return { success: reply.passes, message: reply.summary };
  } catch (error) {
    console.error(
      'merge check could not ask Sore Spot',
      error instanceof Error ? error.message : error,
    );
    return { success: true, message: WORDS.couldNotCheck };
  }
}
