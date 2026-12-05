/** The pull request card: the check's result for this pull request, and a person's answer. */
import type { BridgeCheckReply } from '../../../src/shared/bridge/protocol';
import type { AnswerInput, CardState } from '../shared/api';
import { PlainError } from '../shared/api';
import { WORDS } from '../shared/words';
import { BridgeUnreachable, callBridge } from './bridgeClient';
import { checkPullRequest } from './mergeCheck';
import { readPairing } from './pairing';
import type { PullRequestRef } from './pullRequest';
import { readChange } from './pullRequest';

const problemOf = (error: unknown): string =>
  error instanceof PlainError || error instanceof BridgeUnreachable
    ? `${error.message} ${WORDS.couldNotCheck}`
    : WORDS.couldNotCheck;

export async function readCard(ref: PullRequestRef): Promise<CardState> {
  try {
    const reply = await checkPullRequest(ref);
    return reply ? { paired: true, reply } : { paired: false };
  } catch (error) {
    console.error('card could not ask Sore Spot', error instanceof Error ? error.message : error);
    return { paired: true, problem: problemOf(error) };
  }
}

/**
 * The person on the card answers as themselves. The change is read again from Bitbucket:
 * nothing the screen sends decides which files or which work item the answer is for.
 */
export async function answerOnCard(
  ref: PullRequestRef,
  input: AnswerInput,
  accountId: string | undefined,
): Promise<CardState> {
  const pairing = await readPairing();
  if (!pairing) return { paired: false };
  const change = await readChange(ref);
  if (!change.workItemKey)
    throw new PlainError('Name the Jira work item in the pull request title or branch first.');
  const reply = await callBridge<BridgeCheckReply>(pairing, {
    kind: 'answer',
    repository: change.repository,
    paths: change.paths,
    workItemKey: change.workItemKey,
    soreSpotId: input.soreSpotId,
    answer: input.answer,
    reason: input.reason,
    accountId,
  });
  return { paired: true, reply };
}
