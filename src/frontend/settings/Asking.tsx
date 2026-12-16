/** When an answer is asked for, how far an agent may go alone, and who reads a new card. */
import React from 'react';
import type { Audience } from '../../shared/domain';
import { AGENT_LINE_MEANING } from '../../shared/words';
import { Quiet } from '../components/basics';
import type { Option } from '../components/Choice';
import { Choice } from '../components/Choice';
import { Levels, Names } from './fields';
import type { PartProps } from './Group';
import { Group } from './Group';

const AUDIENCES: ReadonlyArray<Option<Audience | 'auto'>> = [
  { label: 'Everyone, unless the incident has a security level', value: 'auto' },
  { label: 'Everyone who works on the code', value: 'shared' },
  { label: 'Only people who may see the incident', value: 'limited' },
];

export const Asking = ({ view, team, isDisabled, change }: PartProps) => (
  <Group
    title="When an answer is asked for, and how far an agent may go alone"
    summary="Which severities ask for an answer, need a person to confirm, or are hands off for agents."
  >
    <Names
      id="priority-order"
      label="Priorities as severity, most severe first"
      hint={`Left empty, the site’s own order is used: ${view.site.priorityOrder.join(', ')}.`}
      values={team.priorityOrder}
      isDisabled={isDisabled}
      onChange={(priorityOrder) => change({ priorityOrder })}
    />
    <Levels
      id="answer-levels"
      label="Ask for an answer at this many of the most severe levels"
      value={team.answerLevels}
      order={view.priorityOrder}
      isDisabled={isDisabled}
      onChange={(answerLevels) => change({ answerLevels })}
    />
    <Levels
      id="confirm-levels"
      label="A person must confirm an agent’s answer at this many levels"
      value={team.confirmLevels}
      order={view.priorityOrder}
      isDisabled={isDisabled}
      onChange={(confirmLevels) => change({ confirmLevels })}
    />
    <Levels
      id="hands-off-levels"
      label="An agent must hand the work to a person at this many levels"
      value={team.handsOffLevels}
      order={view.priorityOrder}
      isDisabled={isDisabled}
      onChange={(handsOffLevels) => change({ handsOffLevels })}
    />
    <Quiet>{`Hands off: ${AGENT_LINE_MEANING.hands_off} Confirm: ${AGENT_LINE_MEANING.confirm} Tell: ${AGENT_LINE_MEANING.tell} Each lifts by itself when the sore spot heals.`}</Quiet>
    <Choice
      id="default-audience"
      label="Who may read a new sore spot’s card, until its owner decides"
      options={AUDIENCES}
      value={team.defaultAudience}
      isDisabled={isDisabled}
      onChange={(defaultAudience) => change({ defaultAudience })}
    />
  </Group>
);
