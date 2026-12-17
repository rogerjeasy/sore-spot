/**
 * Which pull request an answer given in Jira, or a confirmation, is bound to. Exactly one
 * waiting: that one. Several: the one the person chose on the card, and only if it is among
 * them, read here on the server. None: it stands for any, as before. When the waiting pull
 * requests cannot be read, nothing is recorded: it is refused, to be tried again.
 */
import { PULL_REQUEST_CHOICE } from '../../shared/answerWords';
import type { AnswerRow } from '../store/rows';
import { pullRequestsWaiting } from '../store/support/pullRequests';
import { UserError } from './workItems';

/** The pull requests that wait on the work item. Refused, in plain words, when unreadable. */
export async function waitingOn(workItemId: string): Promise<string[]> {
  try {
    return await pullRequestsWaiting(workItemId);
  } catch (error) {
    console.error('waiting pull requests not read', error instanceof Error ? error.message : error);
    throw new UserError(PULL_REQUEST_CHOICE.unread);
  }
}

/**
 * The pull request to bind to, or none. `chosen` is what a screen sent: never trusted, only
 * looked up among those that wait.
 */
export async function bindingOf(
  workItemId: string,
  chosen: string | undefined,
): Promise<string | undefined> {
  const waiting = await waitingOn(workItemId);
  if (chosen !== undefined) {
    if (!waiting.includes(chosen)) throw new UserError(PULL_REQUEST_CHOICE.gone);
    return chosen;
  }
  if (waiting.length > 1) throw new UserError(PULL_REQUEST_CHOICE.choose(waiting));
  return waiting[0];
}

/**
 * What a confirmation binds: the answers given with no pull request, to the one bound as for
 * an answer. An answer already given for a pull request keeps it: it is never re-bound, and a
 * choice of another is refused before anything is recorded.
 */
export async function confirmationBinding(
  workItemId: string,
  answers: ReadonlyArray<Pick<AnswerRow, 'id' | 'pullRequest'>>,
  chosen: string | undefined,
): Promise<{ pullRequest?: string; unbound: string[] }> {
  const other = answers.find(
    (answer) => answer.pullRequest && chosen !== undefined && answer.pullRequest !== chosen,
  );
  if (other?.pullRequest)
    throw new UserError(PULL_REQUEST_CHOICE.boundElsewhere(other.pullRequest));
  const unbound = answers.filter((answer) => !answer.pullRequest).map((answer) => answer.id);
  if (unbound.length === 0) return { unbound };
  return { pullRequest: await bindingOf(workItemId, chosen), unbound };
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
