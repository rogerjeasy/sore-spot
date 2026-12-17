import type { AnswerView } from './views/card';

/**
 * A restricted card's answer: its kind, its words and whether a person confirmed it stay;
 * what it waits for, what it covers and which pull request it was given for do not.
 */
export const restrictedAnswer = (answer: AnswerView): AnswerView => ({
  ...answer,
  waitingFor: undefined,
  covers: undefined,
  pullRequest: undefined,
  confirmAgainAt: undefined,
  ...(answer.pullRequest ? { boundToPullRequest: true } : {}),
});
