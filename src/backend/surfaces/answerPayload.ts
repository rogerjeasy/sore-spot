/**
 * What a screen may say of an answer: the card's own fields. The pull request an answer binds
 * to, and the files a code host listed, never come from a screen: the bridge sends them, and
 * the server reads which pull request's check waits. When several wait, a screen names the one
 * it chose, which the server takes only if it is one of them (services/pullRequestBinding.ts).
 */
import type { AnswerInput } from '../../shared/api';
import { SEEN_TOKEN } from '../services/seenTokens';

/** The pull request a screen chose, if it sent one as text. */
export const chosenPullRequest = (payload: unknown): string | undefined => {
  const chosen = (payload as { forPullRequest?: unknown } | undefined)?.forPullRequest;
  return typeof chosen === 'string' && chosen ? chosen : undefined;
};

/** More waiting pull requests than this on one screen are not read. */
const MAX_SEEN = 50;

/**
 * The tokens of the head commits a screen showed, as it sent them back: only what reads as a
 * token is kept. Always a list, so a screen that sent none is refused wherever a waiting pull
 * request has a head (services/pullRequestBinding.ts).
 */
export function seenOf(payload: unknown): string[] {
  const raw = (payload as { seen?: unknown } | undefined)?.seen;
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, MAX_SEEN)
    .filter((each): each is string => typeof each === 'string' && SEEN_TOKEN.test(each));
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
    seen: seenOf(payload),
  };
}
