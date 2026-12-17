/** The answer a change has already given, and the confirmation it may still wait for. */
import React, { useState } from 'react';
import { Inline, LoadingButton, Lozenge, Stack, Text, useProductContext } from '@forge/react';
import type { AnswerKind, World } from '../../../shared/domain';
import { formatDate } from '../../../shared/format';
import { ANSWER_NEW_COMMITS, PULL_REQUEST_CHOICE } from '../../../shared/answerWords';
import { CONFIRM_WHO } from '../../../shared/verdictWords';
import type { AnswerView, PullRequestOption } from '../../../shared/views/card';
import { ANSWER_WORD, LABEL } from '../../../shared/words';
import { call } from '../../api';
import { useRun } from '../../hooks/useRun';
import { Problem, Quiet } from '../basics';
import { choicesFor } from '../../choosePullRequest';
import { chosenOf, mustChoose, PullRequestChoice, WaitsAt } from '../PullRequestChoice';

/** Waiting wears yellow on every screen; the other two answers let the work go on. */
const ANSWER_APPEARANCE = {
  not_affected: 'default',
  plan_changed: 'inprogress',
  waiting: 'moved',
  follow_up_fix: 'success',
} as const satisfies Record<AnswerKind, string>;

const byLine = (answer: AnswerView): string => {
  const who = answer.by.name ?? 'a person';
  const actor = answer.actorKind === 'agent' ? `An agent, for ${who}` : who;
  return `${actor} · ${formatDate(answer.at)}`;
};

const confirmedLine = (answer: AnswerView): string | undefined =>
  answer.confirmedBy?.name
    ? `Confirmed by ${answer.confirmedBy.name}${answer.confirmedAt ? `, ${formatDate(answer.confirmedAt)}` : ''}.`
    : undefined;

/**
 * What the answer was given for, so whoever confirms it knows what they stand behind: its
 * files, and the pull request it stays with.
 */
const Covers = ({ answer }: { answer: AnswerView }) => (
  <>
    {answer.covers ? <Quiet>{answer.covers}</Quiet> : null}
    {answer.pullRequest ? <Quiet>{PULL_REQUEST_CHOICE.givenFor(answer.pullRequest)}</Quiet> : null}
  </>
);

interface ConfirmationProps {
  answer: AnswerView;
  world: World;
  onChanged: () => void;
  confirmedTogether?: boolean;
  pullRequests?: readonly PullRequestOption[];
  /** The head commit each waiting pull request is at, sent back with a confirmation. */
  heads?: Readonly<Record<string, string>>;
  /** A token per waiting pull request and head, sent back so the server knows what was seen. */
  tokens?: readonly string[];
}

/** The button that confirms one answer, after the pull request it is for, if several wait. */
const ConfirmOne = ({ answer, onChanged, ...props }: ConfirmationProps) => {
  // An answer given for a pull request is confirmed for it: there is nothing to choose.
  const pullRequests = choicesFor(props.pullRequests, [answer]);
  const { busy, error, run } = useRun();
  const [chosen, setChosen] = useState<string>();
  const confirm = async () => {
    const payload = {
      answerId: answer.id,
      ...chosenOf(pullRequests, chosen),
      seen: [...(props.tokens ?? [])],
    };
    if (await run(() => call('confirmAnswer', payload))) onChanged();
  };
  return (
    <Stack space="space.075">
      <WaitsAt heads={props.heads} />
      <PullRequestChoice pullRequests={pullRequests} chosen={chosen} onChoose={setChosen} />
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance="moved">{LABEL.unconfirmed}</Lozenge>
        <LoadingButton
          appearance="primary"
          spacing="compact"
          isLoading={busy}
          isDisabled={mustChoose(pullRequests, chosen)}
          onClick={confirm}
        >
          Confirm this answer
        </LoadingButton>
      </Inline>
      <Problem message={error} />
    </Stack>
  );
};

/**
 * An answer confirmed at an older head of its pull request, which has new commits: a person
 * confirms it again at the head shown, under the same rights as the first confirmation.
 */
const ConfirmAgain = ({ answer, onChanged, tokens }: ConfirmationProps) => {
  const { busy, error, run } = useRun();
  const at = answer.confirmAgainAt;
  if (!at || !answer.pullRequest) return null;
  const confirm = async () => {
    const payload = { answerId: answer.id, seen: [...(tokens ?? [])] };
    if (await run(() => call('confirmAgain', payload))) onChanged();
  };
  return (
    <Stack space="space.075">
      <Text>{ANSWER_NEW_COMMITS}</Text>
      <Inline>
        <LoadingButton appearance="primary" spacing="compact" isLoading={busy} onClick={confirm}>
          {PULL_REQUEST_CHOICE.confirmAgain(at)}
        </LoadingButton>
      </Inline>
      <Problem message={error} />
    </Stack>
  );
};

/**
 * An agent's answer after a severe incident stays unconfirmed until a person stands behind it.
 * On a site's own records that is someone other than the person the agent works for; the
 * backend refuses them too. On sample data they may, to try the loop alone, and are told so.
 */
const Confirmation = (props: ConfirmationProps) => {
  const { answer, world, confirmedTogether } = props;
  const viewer = useProductContext()?.accountId;
  if (!answer.unconfirmed) {
    const line = confirmedLine(answer);
    return (
      <Stack space="space.075">
        {line ? <Quiet>{line}</Quiet> : null}
        <ConfirmAgain {...props} />
      </Stack>
    );
  }
  const own = viewer !== undefined && answer.by.accountId === viewer;
  const blocked = own && world !== 'sample';
  if (confirmedTogether && !blocked)
    return (
      <Inline>
        <Lozenge appearance="moved">{LABEL.unconfirmed}</Lozenge>
      </Inline>
    );
  return (
    <Stack space="space.075">
      <Covers answer={answer} />
      {blocked ? (
        <Inline>
          <Lozenge appearance="moved">{LABEL.unconfirmed}</Lozenge>
        </Inline>
      ) : (
        <ConfirmOne {...props} />
      )}
      {blocked ? (
        <Text>{CONFIRM_WHO.notTheirs(answer.actorKind, answer.by.name)}</Text>
      ) : (
        <Quiet>A named person must confirm an agent’s answer before the change is merged.</Quiet>
      )}
      {own && !blocked ? <Quiet>{CONFIRM_WHO.sampleAlone}</Quiet> : null}
    </Stack>
  );
};

export const CurrentAnswer = (props: ConfirmationProps) => (
  <Stack space="space.075">
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Lozenge appearance={ANSWER_APPEARANCE[props.answer.kind]}>
        {ANSWER_WORD[props.answer.kind]}
      </Lozenge>
      {props.answer.waitingFor ? <Text>{`for ${props.answer.waitingFor.key}`}</Text> : null}
    </Inline>
    <Text>{`“${props.answer.line}”`}</Text>
    <Quiet>{byLine(props.answer)}</Quiet>
    <Confirmation {...props} />
  </Stack>
);
