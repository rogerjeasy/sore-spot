/** What a card sends when several pull requests of its work item wait (PullRequestChoice). */

/** True when the person must choose before the answer or confirmation is sent. */
export const mustChoose = (pullRequests: readonly string[] | undefined, chosen?: string) =>
  (pullRequests?.length ?? 0) > 1 && !chosen;

/** What to send: the choice, only when there was one to make. */
export const chosenOf = (pullRequests: readonly string[] | undefined, chosen?: string) =>
  (pullRequests?.length ?? 0) > 1 && chosen ? { forPullRequest: chosen } : {};

/**
 * The pull requests to choose among for these answers: none when each was already given for
 * one, since a confirmation keeps it.
 */
export const choicesFor = (
  pullRequests: readonly string[] | undefined,
  answers: ReadonlyArray<{ pullRequest?: string; boundToPullRequest?: boolean }>,
) =>
  answers.some((answer) => !answer.pullRequest && !answer.boundToPullRequest)
    ? pullRequests
    : undefined;
