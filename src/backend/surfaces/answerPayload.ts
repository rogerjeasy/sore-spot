/**
 * What a screen may say of an answer: the card's own fields. The pull request an answer binds
 * to, and the files a code host listed, never come from a screen: the bridge sends them, and
 * the server reads which pull request's check waits. When several wait, a screen names the one
 * it chose, which the server takes only if it is one of them (services/pullRequestBinding.ts).
 */
import type { AnswerInput } from '../../shared/api';

/** The pull request a screen chose, if it sent one as text. */
export const chosenPullRequest = (payload: unknown): string | undefined => {
  const chosen = (payload as { forPullRequest?: unknown } | undefined)?.forPullRequest;
  return typeof chosen === 'string' && chosen ? chosen : undefined;
};

export function answerFromScreen(payload: AnswerInput): AnswerInput {
  const { soreSpotId, workItemKey, kind, line, followUpId, covers } = payload;
  return {
    soreSpotId,
    workItemKey,
    kind,
    line,
    ...(followUpId !== undefined ? { followUpId } : {}),
    ...(covers !== undefined ? { covers } : {}),
    ...(chosenPullRequest(payload) ? { forPullRequest: chosenPullRequest(payload) } : {}),
  };
}
