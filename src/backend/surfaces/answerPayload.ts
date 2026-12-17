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

const HEAD_SHA = /^[0-9a-f]{7,64}$/;
/** More waiting pull requests than this on one screen are not read. */
const MAX_SEEN = 50;

/**
 * The head commits a screen showed, by pull request, as it sent them back: only text that
 * reads as a commit is kept. Always an object, so a screen that sent none is refused wherever
 * a waiting pull request has a head (services/pullRequestBinding.ts).
 */
export function seenHeadsOf(payload: unknown): Record<string, string> {
  const raw = (payload as { seenHeads?: unknown } | undefined)?.seenHeads;
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>)
      .slice(0, MAX_SEEN)
      .filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === 'string' && HEAD_SHA.test(entry[1]),
      ),
  );
}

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
    seenHeads: seenHeadsOf(payload),
  };
}
