/** The three answers, and the answer a change has already given (CurrentAnswer.tsx). */
import React, { useState } from 'react';
import { Button, Inline, LoadingButton, Stack, Textfield } from '@forge/react';
import type { AnswerKind } from '../../../shared/domain';
import { answerChoices } from '../../../shared/domain';
import type { CardView, PullRequestOption } from '../../../shared/views/card';
import {
  ANSWER_MEANING,
  ANSWER_WORD,
  ASKED_WORD,
  rehearsalAskLine,
  REPOSITORY_PLACE,
  SENTENCE,
} from '../../../shared/words';
import { call } from '../../api';
import { useRun } from '../../hooks/useRun';
import { Problem, Quiet } from '../basics';
import { forCard } from '../../choosePullRequest';
import { chosenOf, mustChoose, PullRequestChoice, WaitsAt } from '../PullRequestChoice';
import { CurrentAnswer } from './CurrentAnswer';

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
  /** Several pull requests of the work item wait: the answer names the one it is for. */
  pullRequests?: readonly PullRequestOption[];
  /** The head commit each waiting pull request is at, sent back with an answer. */
  heads?: Readonly<Record<string, string>>;
  /** A token per waiting pull request and head, sent back so the server knows what was seen. */
  tokens?: readonly string[];
}

interface FormProps extends AnswerProps {
  workItemKey: string;
  onCancel?: () => void;
}

interface KindChoiceProps {
  card: CardView;
  kind?: AnswerKind;
  onChoose: (kind: AnswerKind) => void;
}

/** The answers this card offers, one to choose. */
const KindChoice = ({ card, kind, onChoose }: KindChoiceProps) => (
  <Inline space="space.050" shouldWrap rowSpace="space.050">
    {answerChoices(card.cure).map((each) => (
      <Button
        key={each}
        isSelected={kind === each}
        spacing="compact"
        onClick={() => onChoose(each)}
      >
        {ANSWER_WORD[each]}
      </Button>
    ))}
  </Inline>
);

const AnswerForm = (props: FormProps) => {
  const { card, workItemKey, onChanged, onCancel, pullRequests, heads } = props;
  const [kind, setKind] = useState<AnswerKind>();
  const [line, setLine] = useState('');
  const [chosen, setChosen] = useState<string>();
  const { busy, error, run } = useRun();
  const save = async () => {
    if (!kind) return;
    // The answer is given for what this card showed, and nothing more.
    const covers = card.covers?.entryIds ?? [];
    const input = {
      soreSpotId: card.soreSpotId,
      workItemKey,
      kind,
      line,
      covers,
      ...chosenOf(pullRequests, chosen),
      seen: [...(props.tokens ?? [])],
    };
    if (await run(() => call('giveAnswer', input))) onChanged();
  };
  return (
    <Stack space="space.100">
      <KindChoice card={card} kind={kind} onChoose={setKind} />
      {kind ? (
        <Stack space="space.075">
          <Quiet>{ANSWER_MEANING[kind]}</Quiet>
          <Textfield
            aria-label="One line saying why"
            placeholder="One line, in your own words"
            defaultValue={line}
            onChange={(event) => setLine(event.target.value)}
          />
          <WaitsAt heads={heads} />
          <PullRequestChoice pullRequests={pullRequests} chosen={chosen} onChoose={setChosen} />
          <Inline space="space.100">
            <LoadingButton
              appearance="primary"
              spacing="compact"
              isLoading={busy}
              isDisabled={
                (!line.trim() && kind !== 'follow_up_fix') || mustChoose(pullRequests, chosen)
              }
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

export const AnswerSection = (given: AnswerProps) => {
  const props = forCard(given.card, given);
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
          pullRequests={props.pullRequests}
          heads={props.heads}
          tokens={props.tokens}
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
