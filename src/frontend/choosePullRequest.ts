/** What a card sends when several pull requests of its work item wait (PullRequestChoice). */
import { PULL_REQUEST_CHOICE } from '../shared/answerWords';
import type { CardView, PullRequestOption } from '../shared/views/card';

/** True when the person must choose before the answer or confirmation is sent. */
export const mustChoose = (
  pullRequests: readonly PullRequestOption[] | undefined,
  chosen?: string,
) => (pullRequests?.length ?? 0) > 1 && !chosen;

/** What to send: the choice, only when there was one to make. */
export const chosenOf = (
  pullRequests: readonly PullRequestOption[] | undefined,
  chosen?: string,
) => ((pullRequests?.length ?? 0) > 1 && chosen ? { forPullRequest: chosen } : {});

/**
 * The pull requests to choose among for these answers: none when each was already given for
 * one, since a confirmation keeps it.
 */
export const choicesFor = (
  pullRequests: readonly PullRequestOption[] | undefined,
  answers: ReadonlyArray<{ pullRequest?: string; boundToPullRequest?: boolean }>,
) =>
  answers.some((answer) => !answer.pullRequest && !answer.boundToPullRequest)
    ? pullRequests
    : undefined;

/**
 * What one card shows of the waiting pull requests. A restricted card names none, though other
 * cards on the screen are shown in full: its choices are numbered, and it shows no heads.
 */
export const forCard = <T extends { pullRequests?: readonly PullRequestOption[]; heads?: unknown }>(
  card: Pick<CardView, 'form'>,
  props: T,
): T =>
  card.form === 'restricted'
    ? {
        ...props,
        pullRequests: props.pullRequests?.map((each, index) => ({
          value: each.value,
          label: PULL_REQUEST_CHOICE.numbered(index),
        })),
        heads: undefined,
      }
    : props;
