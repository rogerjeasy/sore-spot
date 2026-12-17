/**
 * What a screen may say of an answer: the card's own fields. The pull request an answer binds
 * to, and the files a code host listed, never come from a screen: the bridge sends them, and
 * the server reads which pull request's check waits.
 */
import type { AnswerInput } from '../../shared/api';

export function answerFromScreen(payload: AnswerInput): AnswerInput {
  const { soreSpotId, workItemKey, kind, line, followUpId, covers } = payload;
  return {
    soreSpotId,
    workItemKey,
    kind,
    line,
    ...(followUpId !== undefined ? { followUpId } : {}),
    ...(covers !== undefined ? { covers } : {}),
  };
}
