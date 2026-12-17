/** The three answers, and the answer a change has already given. */
import React, { useState } from 'react';
import {
  Button,
  Inline,
  LoadingButton,
  Lozenge,
  Stack,
  Text,
  Textfield,
  useProductContext,
} from '@forge/react';
import type { AnswerKind, World } from '../../../shared/domain';
import { answerChoices } from '../../../shared/domain';
import { formatDate } from '../../../shared/format';
import { CONFIRM_WHO } from '../../../shared/verdictWords';
import type { AnswerView, CardView } from '../../../shared/views/card';
import {
  ANSWER_MEANING,
  ANSWER_WORD,
  ASKED_WORD,
  LABEL,
  rehearsalAskLine,
  REPOSITORY_PLACE,
  SENTENCE,
} from '../../../shared/words';
import { call } from '../../api';
import { useRun } from '../../hooks/useRun';
import { Problem, Quiet } from '../basics';

/** Waiting wears yellow on every screen; the other two answers let the work go on. */
const ANSWER_APPEARANCE = {
  not_affected: 'default',
  plan_changed: 'inprogress',
  waiting: 'moved',
  follow_up_fix: 'success',
} as const satisfies Record<AnswerKind, string>;

export interface AnswerProps {
  card: CardView;
  /** The work item the change belongs to. Without one, the check is a rehearsal. */
  workItemKey?: string;
  onChanged: () => void;
  /**
   * On a work item's panel, every agent answer is confirmed at once, above the cards: a card
   * then shows only that its answer is not confirmed yet, with no button of its own.
   */
  confirmedTogether?: boolean;
}

const byLine = (answer: AnswerView): string => {
  const who = answer.by.name ?? 'a person';
  const actor = answer.actorKind === 'agent' ? `An agent, for ${who}` : who;
  return `${actor} · ${formatDate(answer.at)}`;
};

const confirmedLine = (answer: AnswerView): string | undefined =>
  answer.confirmedBy?.name
    ? `Confirmed by ${answer.confirmedBy.name}${answer.confirmedAt ? `, ${formatDate(answer.confirmedAt)}` : ''}.`
    : undefined;

/** What the answer was given for, so whoever confirms it knows what they stand behind. */
const Covers = ({ answer }: { answer: AnswerView }) =>
  answer.covers ? <Quiet>{answer.covers}</Quiet> : null;

interface ConfirmationProps {
  answer: AnswerView;
  world: World;
  onChanged: () => void;
  confirmedTogether?: boolean;
}

/**
 * An agent's answer after a severe incident stays unconfirmed until a person stands behind it.
 * On a site's own records that is someone other than the person the agent works for; the
 * backend refuses them too. On sample data they may, to try the loop alone, and are told so.
 */
const Confirmation = ({ answer, world, onChanged, confirmedTogether }: ConfirmationProps) => {
  const { busy, error, run } = useRun();
  const viewer = useProductContext()?.accountId;
  const confirm = async () => {
    if (await run(() => call('confirmAnswer', { answerId: answer.id }))) onChanged();
  };
  if (!answer.unconfirmed) {
    const line = confirmedLine(answer);
    return line ? <Quiet>{line}</Quiet> : null;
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
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance="moved">{LABEL.unconfirmed}</Lozenge>
        {blocked ? null : (
          <LoadingButton appearance="primary" spacing="compact" isLoading={busy} onClick={confirm}>
            Confirm this answer
          </LoadingButton>
        )}
      </Inline>
      {blocked ? (
        <Text>{CONFIRM_WHO.notTheirs(answer.actorKind, answer.by.name)}</Text>
      ) : (
        <Quiet>A named person must confirm an agent’s answer before the change is merged.</Quiet>
      )}
      {own && !blocked ? <Quiet>{CONFIRM_WHO.sampleAlone}</Quiet> : null}
      <Problem message={error} />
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

interface FormProps extends AnswerProps {
  workItemKey: string;
  onCancel?: () => void;
}

const AnswerForm = ({ card, workItemKey, onChanged, onCancel }: FormProps) => {
  const [kind, setKind] = useState<AnswerKind>();
  const [line, setLine] = useState('');
  const { busy, error, run } = useRun();
  const save = async () => {
    if (!kind) return;
    // The answer is given for what this card showed, and nothing more.
    const covers = card.covers?.entryIds ?? [];
    const input = { soreSpotId: card.soreSpotId, workItemKey, kind, line, covers };
    if (await run(() => call('giveAnswer', input))) onChanged();
  };
  return (
    <Stack space="space.100">
      <Inline space="space.050" shouldWrap rowSpace="space.050">
        {answerChoices(card.cure).map((each) => (
          <Button
            key={each}
            isSelected={kind === each}
            spacing="compact"
            onClick={() => setKind(each)}
          >
            {ANSWER_WORD[each]}
          </Button>
        ))}
      </Inline>
      {kind ? (
        <Stack space="space.075">
          <Quiet>{ANSWER_MEANING[kind]}</Quiet>
          <Textfield
            aria-label="One line saying why"
            placeholder="One line, in your own words"
            defaultValue={line}
            onChange={(event) => setLine(event.target.value)}
          />
          <Inline space="space.100">
            <LoadingButton
              appearance="primary"
              spacing="compact"
              isLoading={busy}
              isDisabled={!line.trim() && kind !== 'follow_up_fix'}
              onClick={save}
            >
              Record answer
            </LoadingButton>
            {onCancel ? (
              <Button appearance="subtle" spacing="compact" onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
          </Inline>
        </Stack>
      ) : null}
      <Problem message={error} />
    </Stack>
  );
};

/**
 * A note at the planning moment: the work only names a sore service, or is only in a sore
 * repository (matched by repository only), and nothing is asked.
 */
const isPlanningNote = (card: CardView): boolean =>
  card.places.length > 0 &&
  card.places.every((place) => place.kind === 'service' || place.kind === 'repo');

const planningLine = (card: CardView): string =>
  card.places.some((place) => place.kind === 'repo')
    ? REPOSITORY_PLACE.planningNote
    : SENTENCE.planningNote;

export const AnswerSection = (props: AnswerProps) => {
  const { card, workItemKey, onChanged } = props;
  const [changing, setChanging] = useState(false);
  // A restricted card still says what is asked, and takes the answer (architecture, 15.2).
  if (card.state !== 'open' || card.form === 'note') return null;
  // An answer already given wins over the planning note: a work item whose places name only a
  // service may still have been checked against a file, by a person or by an agent through MCP.
  if (isPlanningNote(card) && !card.currentAnswer) return <Quiet>{planningLine(card)}</Quiet>;
  if (card.currentAnswer && !changing) {
    return (
      <Stack space="space.075">
        <CurrentAnswer
          answer={card.currentAnswer}
          world={card.world}
          onChanged={onChanged}
          confirmedTogether={props.confirmedTogether}
        />
        {workItemKey ? (
          <Inline>
            <Button spacing="compact" onClick={() => setChanging(true)}>
              Change the answer
            </Button>
          </Inline>
        ) : null}
      </Stack>
    );
  }
  if (!workItemKey) return <Quiet>{rehearsalAskLine(card.asked)}</Quiet>;
  const done = () => {
    setChanging(false);
    onChanged();
  };
  return (
    <Stack space="space.075">
      <Quiet>{ASKED_WORD[card.asked]}</Quiet>
      <AnswerForm
        {...props}
        workItemKey={workItemKey}
        onChanged={done}
        onCancel={changing ? () => setChanging(false) : undefined}
      />
    </Stack>
  );
};
