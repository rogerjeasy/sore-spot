/** The Sore Spot card on a pull request: what the check found, and the answers asked. */
import React from 'react';
import ForgeReconciler, { Box, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import type { BridgeCard, BridgeCheckReply } from '../../../../src/shared/bridge/protocol';
import type { CardState } from '../../shared/api';
import { WORDS } from '../../shared/words';
import { call } from '../call';
import { useCall } from '../useCall';
import { wrappable } from '../wrappable';
import { Answer } from './Answer';

const readCard = () => call('getCard');

const ANSWER_WORD = {
  not_affected: 'Not affected',
  plan_changed: 'Plan changed',
  waiting: 'Waiting',
  follow_up_fix: 'The follow-up’s fix',
} as const;

const Result = ({ reply }: { reply: BridgeCheckReply }) => (
  <SectionMessage
    appearance={reply.passes ? 'information' : 'warning'}
    title={reply.passes ? 'Nothing holds the merge' : 'The merge waits'}
  >
    <Text>{wrappable(reply.summary)}</Text>
  </SectionMessage>
);

interface SoreSpotProps {
  card: BridgeCard;
  busy: boolean;
  onAnswer: (card: BridgeCard, answer: keyof typeof ANSWER_WORD, reason: string) => void;
}

const SoreSpot = ({ card, busy, onAnswer }: SoreSpotProps) => (
  <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
    <Stack space="space.075">
      {card.lines.map((line, index) => (
        <Text key={index} weight={index === 0 ? 'semibold' : 'regular'}>
          {wrappable(line)}
        </Text>
      ))}
      {card.answer ? (
        <Text>
          {wrappable(
            `Answered: ${ANSWER_WORD[card.answer.kind]}.${card.answer.line ? ` “${card.answer.line}”` : ''}`,
          )}
        </Text>
      ) : null}
      {card.answerable ? (
        <Answer
          // A new answer remounts the form, so it starts empty again.
          key={card.answer?.line ?? 'unanswered'}
          soreSpotId={card.soreSpotId}
          cure={card.cure === true}
          busy={busy}
          onAnswer={(answer, reason) => onAnswer(card, answer, reason)}
        />
      ) : null}
    </Stack>
  </Box>
);

const Body = ({ state, busy, onAnswer }: { state: CardState } & Omit<SoreSpotProps, 'card'>) => {
  if (!state.paired)
    return <SectionMessage appearance="information">{WORDS.notPaired}</SectionMessage>;
  if (state.problem || !state.reply)
    return (
      <SectionMessage appearance="warning">{state.problem ?? WORDS.couldNotCheck}</SectionMessage>
    );
  return (
    <Stack space="space.150">
      <Result reply={state.reply} />
      {state.reply.cards.map((card) => (
        <SoreSpot key={card.soreSpotId} card={card} busy={busy} onAnswer={onAnswer} />
      ))}
    </Stack>
  );
};

const App = () => {
  const { data, error, busy, run } = useCall(readCard);
  const answer: SoreSpotProps['onAnswer'] = (card, kind, reason) =>
    void run(() =>
      call('answer', { soreSpotId: card.soreSpotId, answer: kind, reason, covers: card.covers }),
    );
  if (!data && busy) return <Spinner label="Asking Sore Spot" />;
  return (
    <Stack space="space.150">
      {error ? <SectionMessage appearance="error">{error}</SectionMessage> : null}
      {data ? <Body state={data} busy={busy} onAnswer={answer} /> : null}
      <Text size="small" color="color.text.subtle">
        From Sore Spot in Jira. It never says code is safe: it says what recorded incidents left
        unfinished.
      </Text>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
