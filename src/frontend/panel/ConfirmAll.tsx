/**
 * One confirmation per work item: every agent answer the panel shows, confirmed at once by a
 * named person, under the same rules as one. On a site's own records the person an agent works
 * for may not confirm its answers; the backend refuses them too, and leaves those answers for
 * someone else.
 */
import React, { useState } from 'react';
import { Inline, LoadingButton, Stack, Text, useProductContext } from '@forge/react';
import { CONFIRM_ALL, CONFIRM_WHO } from '../../shared/verdictWords';
import type { AnswerView, CardView, PullRequestOption } from '../../shared/views/card';
import { call } from '../api';
import { Notice, Problem, Quiet } from '../components/basics';
import { choicesFor } from '../choosePullRequest';
import { chosenOf, mustChoose, PullRequestChoice, WaitsAt } from '../components/PullRequestChoice';
import { useRun } from '../hooks/useRun';

interface Waiting {
  answer: AnswerView;
  /** The viewer's own agent answered it, on sample data: allowed, and said so. */
  ownOnSample: boolean;
  /** The viewer's own agent answered it, on a site's own records: someone else confirms it. */
  blocked: boolean;
}

/** The agent answers on these cards that still wait for a person, as this viewer sees them. */
export function answersToConfirm(
  cards: readonly CardView[],
  viewer: string | undefined,
): Waiting[] {
  return cards.flatMap((card) => {
    const answer = card.currentAnswer;
    if (!answer?.unconfirmed) return [];
    const own = viewer !== undefined && answer.by.accountId === viewer;
    return [
      {
        answer,
        ownOnSample: own && card.world === 'sample',
        blocked: own && card.world !== 'sample',
      },
    ];
  });
}

/** True when the panel confirms its answers together, above the cards. */
export const confirmsTogether = (cards: readonly CardView[]): boolean =>
  cards.some((card) => card.currentAnswer?.unconfirmed);

interface Props {
  cards: CardView[];
  onChanged: () => void;
  /** Several pull requests of the work item wait: the confirmation names the one it is for. */
  pullRequests?: readonly PullRequestOption[];
  /** The head commit each waiting pull request is at, sent back with the confirmation. */
  heads?: Readonly<Record<string, string>>;
  /** A token per waiting pull request and head, sent back so the server knows what was seen. */
  tokens?: readonly string[];
}

export const ConfirmAll = ({ cards, onChanged, ...props }: Props) => {
  const viewer = useProductContext()?.accountId;
  const { busy, error, run } = useRun();
  const [said, setSaid] = useState<string>();
  const [chosen, setChosen] = useState<string>();
  const waiting = answersToConfirm(cards, viewer);
  const mine = waiting.filter((each) => !each.blocked);
  // Answers already given for a pull request keep it: a choice is asked only for the rest.
  const pullRequests = choicesFor(
    props.pullRequests,
    mine.map((each) => each.answer),
  );
  // Once confirmed, the cards reload with nothing waiting; what was confirmed stays said.
  if (waiting.length === 0) return said ? <Notice>{<Text>{said}</Text>}</Notice> : null;
  const confirm = async () => {
    const done = await run(async () => {
      const answerIds = waiting.map((each) => each.answer.id);
      const payload = {
        answerIds,
        ...chosenOf(pullRequests, chosen),
        seen: [...(props.tokens ?? [])],
      };
      setSaid((await call('confirmAnswers', payload)).message);
    });
    if (done) onChanged();
  };
  const blocked = waiting.find((each) => each.blocked);
  return (
    <Stack space="space.075">
      {mine.length ? <WaitsAt heads={props.heads} /> : null}
      {mine.length ? (
        <PullRequestChoice pullRequests={pullRequests} chosen={chosen} onChoose={setChosen} />
      ) : null}
      {mine.length ? (
        <Inline>
          <LoadingButton
            appearance="primary"
            isLoading={busy}
            isDisabled={mustChoose(pullRequests, chosen)}
            onClick={confirm}
          >
            {CONFIRM_ALL.button(mine.length)}
          </LoadingButton>
        </Inline>
      ) : null}
      {blocked ? <Text>{CONFIRM_WHO.someoneElse(blocked.answer.by.name)}</Text> : null}
      {mine.some((each) => each.ownOnSample) ? <Quiet>{CONFIRM_WHO.sampleAlone}</Quiet> : null}
      {said ? <Notice>{<Text>{said}</Text>}</Notice> : null}
      <Problem message={error} />
    </Stack>
  );
};
