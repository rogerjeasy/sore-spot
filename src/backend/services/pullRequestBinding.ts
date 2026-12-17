/**
 * Which pull request an answer given in Jira, or a confirmation, is bound to. Exactly one
 * waiting: that one. Several: the one the person chose on the card, and only if it is among
 * them, read here on the server. None: it stands for any, as before. When the waiting pull
 * requests cannot be read, nothing is recorded: it is refused, to be tried again.
 */
import { PULL_REQUEST_CHOICE } from '../../shared/answerWords';
import type { AnswerRow } from '../store/rows';
import type { WaitingPullRequest } from '../store/support/pullRequests';
import { pullRequestsWaiting, waitingNotes } from '../store/support/pullRequests';
import { UserError } from './workItems';

/**
 * The pull requests that wait on the work item, each with the head commit it was last checked
 * at. Refused, in plain words, when unreadable.
 */
export async function waitingOn(workItemId: string): Promise<WaitingPullRequest[]> {
  try {
    return await waitingNotes(workItemId);
  } catch (error) {
    console.error('waiting pull requests not read', error instanceof Error ? error.message : error);
    throw new UserError(PULL_REQUEST_CHOICE.unread);
  }
}

/** The waiting pull request to bind to, of those read, or none. */
function chooseAmong(
  waiting: readonly WaitingPullRequest[],
  chosen: string | undefined,
): WaitingPullRequest | undefined {
  if (chosen !== undefined) {
    const found = waiting.find((each) => each.pullRequest === chosen);
    if (!found) throw new UserError(PULL_REQUEST_CHOICE.gone);
    return found;
  }
  if (waiting.length > 1)
    throw new UserError(PULL_REQUEST_CHOICE.choose(waiting.map((each) => each.pullRequest)));
  return waiting[0];
}

/**
 * The pull request to bind to, with the head commit it waits at, or none. `chosen` is what a
 * screen sent: never trusted, only looked up among those that wait.
 */
export async function bindingOf(
  workItemId: string,
  chosen: string | undefined,
): Promise<WaitingPullRequest | undefined> {
  return chooseAmong(await waitingOn(workItemId), chosen);
}

/**
 * What a confirmation binds: the answers given with no pull request, to the one bound as for
 * an answer. An answer already given for a pull request keeps it: it is never re-bound, and a
 * choice of another is refused before anything is recorded. Each confirmation keeps the head
 * commit its pull request waits at, when it waits: on an agent's pull request a new commit
 * after it asks again.
 */
export async function confirmationBinding(
  workItemId: string,
  answers: ReadonlyArray<Pick<AnswerRow, 'id' | 'pullRequest'>>,
  chosen: string | undefined,
): Promise<{ pullRequest?: string; unbound: string[]; heads: Map<string, string> }> {
  const other = answers.find(
    (answer) => answer.pullRequest && chosen !== undefined && answer.pullRequest !== chosen,
  );
  if (other?.pullRequest)
    throw new UserError(PULL_REQUEST_CHOICE.boundElsewhere(other.pullRequest));
  const waiting = await waitingOn(workItemId);
  const unbound = answers.filter((answer) => !answer.pullRequest).map((answer) => answer.id);
  const bound = unbound.length > 0 ? chooseAmong(waiting, chosen) : undefined;
  const headOf = new Map(waiting.map((each) => [each.pullRequest, each.headSha]));
  const heads = new Map<string, string>();
  for (const answer of answers) {
    const head = headOf.get(answer.pullRequest ?? bound?.pullRequest ?? '');
    if (head) heads.set(answer.id, head);
  }
  return { ...(bound ? { pullRequest: bound.pullRequest } : {}), unbound, heads };
}

/** For a card: the pull requests to choose among, when several wait. Unreadable: none shown. */
export async function choicesOn(workItemId: string): Promise<string[] | undefined> {
  try {
    const waiting = await pullRequestsWaiting(workItemId);
    return waiting.length > 1 ? waiting.sort() : undefined;
  } catch {
    // The answer itself reads them again, and is refused if they still cannot be read.
    return undefined;
  }
}
