/**
 * The merge check. It passes when nothing is asked of the change, or what is asked is
 * answered. It fails open, and says so, whenever Sore Spot cannot be asked: a check that
 * blocks every merge when Jira is unreachable would be switched off by the next team.
 */
import { combineCheckReplies, pathBatches } from '../../../src/shared/bridge/batches';
import type { BridgeCheckReply } from '../../../src/shared/bridge/protocol';
import { PlainError } from '../shared/api';
import { WORDS } from '../shared/words';

type PathBatch = ReturnType<typeof pathBatches>[number];
import { callBridge } from './bridgeClient';
import type { Pairing } from './pairing';
import { readPairing } from './pairing';
import type { PullRequestChange, PullRequestRef } from './pullRequest';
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

/** More files than Bitbucket lists: the change cannot be checked whole, so it does not pass. */
export class TooManyFiles extends PlainError {
  constructor() {
    super(WORDS.tooManyFiles);
  }
}

/**
 * The change's check, 500 paths a request, one after another, put back together: every card,
 * and the worst result wins (src/shared/bridge/batches.ts). A small change is one request.
 */
export async function checkChange(
  pairing: Pairing,
  change: PullRequestChange,
  first?: (batch: PathBatch) => Promise<BridgeCheckReply>,
): Promise<BridgeCheckReply> {
  if (change.cut) throw new TooManyFiles();
  const replies: BridgeCheckReply[] = [];
  for (const [index, batch] of pathBatches(change.paths, change.renames).entries())
    replies.push(
      index === 0 && first
        ? await first(batch)
        : await callBridge<BridgeCheckReply>(pairing, {
            kind: 'check',
            repository: change.repository,
            ...batch,
            workItemKey: change.workItemKey,
            accountId: change.authorAccountId,
          }),
    );
  return combineCheckReplies(replies);
}

/** The same request the card makes: the pull request's change, as its author's. */
export async function checkPullRequest(ref: PullRequestRef): Promise<BridgeCheckReply | undefined> {
  const pairing = await readPairing();
  if (!pairing) return undefined;
  return checkChange(pairing, await readChange(ref));
}

export async function mergeCheck(event: MergeCheckEvent): Promise<MergeCheckResult> {
  try {
    const reply = await checkPullRequest(refOf(event));
    if (!reply) return { success: true, message: WORDS.notPaired };
    return { success: reply.passes, message: reply.summary };
  } catch (error) {
    // Not a failure to ask: the change is too large to see whole, and part of it must not pass.
    if (error instanceof TooManyFiles) return { success: false, message: error.message };
    console.error(
      'merge check could not ask Sore Spot',
      error instanceof Error ? error.message : error,
    );
    return { success: true, message: WORDS.couldNotCheck };
  }
}
