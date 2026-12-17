/**
 * The merge check. It passes when nothing is asked of the change, or what is asked is
 * answered. It fails open, and says so, only when Sore Spot cannot be reached (no reply in
 * time, the network, or a 5xx): a check that blocks every merge when Jira is down would be
 * switched off by the next team. Everything else holds the merge: Sore Spot refusing the check
 * (a 4xx), a reply that is not a check, and a pull request Bitbucket would not give.
 */
import { combineCheckReplies, pathBatches } from '../../../src/shared/bridge/batches';
import type { BridgeCheckReply } from '../../../src/shared/bridge/protocol';
import { PlainError } from '../shared/api';
import { WORDS } from '../shared/words';

type PathBatch = ReturnType<typeof pathBatches>[number];
import { BridgeSlow, BridgeUnreachable, callBridge } from './bridgeClient';
import type { Pairing } from './pairing';
import { readPairing } from './pairing';
import type { PullRequestChange, PullRequestRef } from './pullRequest';
import { readChange, commitHash } from './pullRequest';

export interface MergeCheckEvent {
  workspace?: { uuid?: string };
  repository?: { uuid?: string };
  pullrequest?: { id?: number; source?: { commit?: { hash?: string } } };
}

interface MergeCheckResult {
  success: boolean;
  message: string;
}

/** The head commit the event names, when it names one: the commit this merge check is for. */
function headOf(event: MergeCheckEvent): { headSha?: string } {
  const headSha = commitHash(event.pullrequest?.source?.commit?.hash);
  return headSha ? { headSha } : {};
}

export function refOf(event: MergeCheckEvent): PullRequestRef {
  const ref: PullRequestRef = {
    workspaceId: event.workspace?.uuid ?? '',
    repositoryId: event.repository?.uuid ?? '',
    pullRequestId: Number(event.pullrequest?.id),
    ...headOf(event),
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
 * What every request of a change names: its pull request, the commit checked, and who made it.
 * An answer given while it waits stands for this pull request, and an agent's for this commit.
 */
export const pullRequestFields = (change: PullRequestChange) => ({
  pullRequest: change.pullRequestId,
  ...(change.headSha ? { headSha: change.headSha } : {}),
});

/**
 * The change's check, 500 paths a request, one after another, put back together: every card,
 * and the worst result wins (src/shared/bridge/batches.ts). A small change is one request.
 * Each says which batch it is, of how many: only a whole change clears the pull request's wait.
 */
export async function checkChange(
  pairing: Pairing,
  change: PullRequestChange,
  first?: (batch: PathBatch) => Promise<BridgeCheckReply>,
): Promise<BridgeCheckReply> {
  if (change.cut) throw new TooManyFiles();
  const replies: BridgeCheckReply[] = [];
  const all = pathBatches(change.paths, change.renames);
  for (const [index, batch] of all.entries()) {
    try {
      replies.push(checkReply(await askBatch(pairing, change, { batch, index, all, first })));
    } catch (error) {
      // A batch out of reach never passes a merge an earlier batch already held.
      if (error instanceof BridgeUnreachable && replies.some((reply) => !reply.passes)) break;
      throw error;
    }
  }
  return combineCheckReplies(replies);
}

/** One batch's request: the first may be an answer (card.ts); the rest are checks. */
function askBatch(
  pairing: Pairing,
  change: PullRequestChange,
  at: {
    batch: PathBatch;
    index: number;
    all: readonly PathBatch[];
    first?: (batch: PathBatch) => Promise<BridgeCheckReply>;
  },
): Promise<BridgeCheckReply> {
  if (at.index === 0 && at.first) return at.first(at.batch);
  return callBridge<BridgeCheckReply>(pairing, {
    kind: 'check',
    repository: change.repository,
    ...at.batch,
    workItemKey: change.workItemKey,
    accountId: change.authorAccountId,
    ...pullRequestFields(change),
    ...(change.byAgent ? { byAgent: change.byAgent } : {}),
    batch: at.index + 1,
    batches: at.all.length,
  });
}

/** A reply that is not a check, as Sore Spot sends one, is never read as a pass. */
export class UnreadableReply extends PlainError {
  constructor() {
    super(WORDS.unreadableReply);
  }
}

function checkReply(reply: unknown): BridgeCheckReply {
  const check = reply as Partial<BridgeCheckReply> | undefined;
  const isCheck =
    check?.kind === 'check' &&
    typeof check.passes === 'boolean' &&
    typeof check.summary === 'string' &&
    Array.isArray(check.cards);
  if (!isCheck) throw new UnreadableReply();
  return check as BridgeCheckReply;
}

/** The same request the card makes: the pull request's change, as its author's. */
export async function checkPullRequest(ref: PullRequestRef): Promise<BridgeCheckReply | undefined> {
  const pairing = await readPairing();
  if (!pairing) return undefined;
  return checkChange(pairing, await readChange(ref));
}

/** Why the merge is held when no check came back: in Sore Spot's words, or this app's. */
function heldBecause(error: unknown): string {
  if (error instanceof TooManyFiles || error instanceof UnreadableReply) return error.message;
  if (error instanceof PlainError)
    return `Sore Spot: not checked. ${error.message} ${WORDS.refused}`;
  return WORDS.notRead;
}

/**
 * Too slow, or a 5xx: Sore Spot may be down, or this change may be too heavy on purpose. A small
 * ping tells them apart: answered, Sore Spot is up, and the merge is held.
 */
async function isUp(): Promise<boolean> {
  try {
    const pairing = await readPairing();
    if (!pairing) return false;
    await callBridge(pairing, { kind: 'ping' });
    return true;
  } catch (error) {
    if (error instanceof BridgeUnreachable) return false;
    // Refused or unreadable: it answered, so it is up.
    return true;
  }
}

async function whenNotChecked(error: unknown): Promise<MergeCheckResult> {
  console.error('merge check not made', error instanceof Error ? error.message : error);
  if (error instanceof BridgeSlow && (await isUp()))
    return { success: false, message: WORDS.slowButUp };
  // Only Sore Spot out of reach lets the merge through, and says so.
  if (error instanceof BridgeUnreachable) return { success: true, message: WORDS.couldNotCheck };
  return { success: false, message: heldBecause(error) };
}

export async function mergeCheck(event: MergeCheckEvent): Promise<MergeCheckResult> {
  try {
    const reply = await checkPullRequest(refOf(event));
    if (!reply) return { success: true, message: WORDS.notPaired };
    return { success: reply.passes, message: reply.summary };
  } catch (error) {
    return whenNotChecked(error);
  }
}
