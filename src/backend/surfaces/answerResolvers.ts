/**
 * The calls that answer a card and confirm an agent's answer. Who answers, and for which work
 * item a panel confirms, come from the platform; a pull request a screen names is only looked
 * up among those waiting (services/pullRequestBinding.ts).
 */
import { CONFIRM_ALL, CONFIRM_WHO } from '../../shared/verdictWords';
import { giveAnswer } from '../services/answers';
import { confirmAgain, confirmAnswer, confirmAnswersOnWorkItem } from '../services/confirmations';
import { UserError } from '../services/workItems';
import { answerFromScreen, chosenPullRequest, seenHeadsOf } from './answerPayload';
import type { Handlers } from './resolverKit';

export const answerHandlers: Pick<
  Handlers,
  'giveAnswer' | 'confirmAnswer' | 'confirmAnswers' | 'confirmAgain'
> = {
  giveAnswer: async (payload, caller) => {
    const by = await caller.named();
    const given = await giveAnswer({
      // Only the card's own fields: never the pull request it binds to, nor a code host's files.
      // When several wait, the one it is for, which the service looks up among them.
      ...answerFromScreen(payload),
      actor: caller.actor,
      by,
      surface: caller.issue ? 'panel' : 'check_screen',
      readers: ['user'],
    });
    // Where the person's own agent answered too, their answer waits for someone else.
    if (given.neededConfirmation) return { message: CONFIRM_WHO.afterOwnAgent };
    return {
      message:
        'Your answer is recorded. It shows on the work item and counts toward the follow-up.',
    };
  },
  confirmAnswer: async (payload, caller) => {
    await confirmAnswer(
      payload.answerId,
      await caller.named(),
      chosenPullRequest(payload),
      seenHeadsOf(payload),
    );
    return { message: 'Confirmed. The answer now stands with your name behind it.' };
  },
  confirmAgain: async (payload, caller) => {
    await confirmAgain(payload.answerId, await caller.named(), seenHeadsOf(payload));
    return { message: 'Confirmed again, at the commit you saw.' };
  },
  confirmAnswers: async (payload, caller) => {
    // The work item comes from where the panel runs, never from the payload.
    if (!caller.issue) throw new UserError('This panel belongs on a work item.');
    const done = await confirmAnswersOnWorkItem(
      caller.issue.id,
      payload?.answerIds ?? [],
      await caller.named(),
      { forPullRequest: chosenPullRequest(payload), seen: seenHeadsOf(payload) },
    );
    return { message: CONFIRM_ALL.done(done.confirmed, caller.issue.key, done.leftForSomeoneElse) };
  },
};
