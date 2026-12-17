/**
 * The panel's first line: one lozenge and one sentence that say what this work item is to
 * Sore Spot. The colours are the same as everywhere else: open red, waiting yellow, healed
 * green, a proposal grey.
 */
import React from 'react';
import type { LozengeProps } from '@forge/react';
import { Inline, Lozenge, Stack, Text } from '@forge/react';
import { answeredLine } from '../../shared/cardWords';
import { plural } from '../../shared/format';
import { CONFIRM_ALL, FOLLOW_UP_VERDICT, shippedLine } from '../../shared/verdictWords';
import type { PanelView } from '../../shared/views/panel';
import { SampleTag } from '../components/basics';
import { STATE_APPEARANCE } from '../components/Mark';

interface Said {
  word: string;
  appearance: LozengeProps['appearance'];
  line: string;
}

const answerAsked = (view: PanelView): boolean =>
  view.check.cards.some(
    (card) => card.state === 'open' && card.asked !== 'nothing' && !card.currentAnswer,
  );

/** A card on this work item still asks for an answer: recording it is the primary action. */
export const needsAnAnswer = answerAsked;

const unconfirmedCount = (view: PanelView): number =>
  view.check.cards.filter((card) => card.currentAnswer?.unconfirmed).length;

/** On a follow-up's own work item: shipped, done but not deployed, or still to ship. */
function followUpVerdict(pressure: NonNullable<PanelView['pressure']>): Said {
  if (pressure.done)
    return {
      word: FOLLOW_UP_VERDICT.shipped,
      appearance: 'success',
      line: shippedLine(pressure.outcome),
    };
  if (pressure.doneInJira)
    return {
      word: FOLLOW_UP_VERDICT.doneInJira,
      appearance: 'moved',
      line: FOLLOW_UP_VERDICT.doneInJiraLine,
    };
  return {
    word: FOLLOW_UP_VERDICT.notDeployed,
    appearance: 'removed',
    line: FOLLOW_UP_VERDICT.notDeployedLine,
  };
}

/** In order: what this work item is waiting for, what it is, then what its change touches. */
export function verdictOf(view: PanelView): Said | undefined {
  const { pressure, incident, waiting, check } = view;
  if (waiting.length)
    return {
      word: 'Waiting',
      appearance: 'moved',
      line: `Waiting for ${waiting.map((item) => item.waitingFor.key).join(', ')} to ship. You are told here when it does.`,
    };
  if (pressure) return followUpVerdict(pressure);
  if (incident)
    return {
      word: incident.state === 'healed' ? 'Healed' : 'Sore spot',
      appearance: STATE_APPEARANCE[incident.state],
      line:
        incident.state === 'healed'
          ? 'This incident’s follow-ups have shipped. Its code is quiet again.'
          : `This incident left ${plural(incident.unfinished, 'unfinished follow-up')}. Until they ship, the code says so.`,
    };
  if (check.outcome === 'hands_off')
    return {
      word: 'Hands off',
      appearance: 'removed',
      line: 'This work changes sore code an agent may not touch. Give it to a person.',
    };
  if (!answerAsked(view) && unconfirmedCount(view))
    return {
      word: CONFIRM_ALL.word,
      appearance: 'moved',
      line: CONFIRM_ALL.line(unconfirmedCount(view)),
    };
  if (answerAsked(view))
    return {
      word: 'Answer needed',
      appearance: 'removed',
      line: 'This work changes code an incident left sore. Read what to watch for, then answer.',
    };
  if (check.cards.some((card) => card.currentAnswer))
    return { word: 'Answered', appearance: 'success', line: answeredLine(check.cards) };
  if (check.cards.length)
    return {
      word: 'Sore spot',
      appearance: 'removed',
      line: 'This work changes code an incident left sore.',
    };
  return undefined;
}

export const Verdict = ({ view }: { view: PanelView }) => {
  const said = verdictOf(view);
  if (!said) return null;
  const world = view.pressure?.world ?? view.incident?.world ?? view.check.cards[0]?.world;
  return (
    <Stack space="space.075">
      <Inline space="space.075" alignBlock="center" shouldWrap>
        <Lozenge appearance={said.appearance} isBold>
          {said.word}
        </Lozenge>
        {world ? <SampleTag world={world} /> : null}
      </Inline>
      <Text weight="medium">{said.line}</Text>
    </Stack>
  );
};
