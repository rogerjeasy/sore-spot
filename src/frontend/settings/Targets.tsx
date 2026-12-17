/** The target for a follow-up, and the switch that brings the extras onto the everyday path. */
import React from 'react';
import { TARGET_SOURCE } from '../../shared/settings';
import { Quiet } from '../components/basics';
import type { Option } from '../components/Choice';
import { Choice } from '../components/Choice';
import type { PartProps } from './Group';
import { Group } from './Group';

const WEEKS: ReadonlyArray<Option<string>> = ['1', '2', '3', '4', '6', '8', '12', '16', '26'].map(
  (value) => ({ label: `${value} weeks`, value }),
);

const ON_OFF: ReadonlyArray<Option<'on' | 'off'>> = [
  { label: 'Off: only the warning, the pressure and the healing', value: 'off' },
  { label: 'On: also proof tests, renames, accepted and retired', value: 'on' },
];

export const Targets = ({ team, isDisabled, change }: PartProps) => (
  <Group
    title="Targets, and what else Sore Spot shows"
    summary="How many weeks a follow-up has before it is late. Targets never change the ranking."
  >
    <Choice
      id="target-severe"
      label="Target for a follow-up of an incident that asks for an answer"
      options={WEEKS}
      value={String(team.targetWeeks.severe)}
      isDisabled={isDisabled}
      onChange={(value) => change({ targetWeeks: { ...team.targetWeeks, severe: Number(value) } })}
    />
    <Choice
      id="target-other"
      label="Target for every other follow-up"
      options={WEEKS}
      value={String(team.targetWeeks.other)}
      isDisabled={isDisabled}
      onChange={(value) => change({ targetWeeks: { ...team.targetWeeks, other: Number(value) } })}
    />
    <Quiet>
      {`${TARGET_SOURCE} A target says how late a follow-up is, as "Week 3 of 4", or "5 months past its 4-week target". It never changes the order of the board, which follows what was counted.`}
    </Quiet>
    <Choice
      id="extras"
      label="Extras"
      options={ON_OFF}
      value={team.extras ? 'on' : 'off'}
      isDisabled={isDisabled}
      onChange={(value) => change({ extras: value === 'on' })}
    />
    <Quiet>
      Off keeps every screen to the loop: warn, weigh, heal. Switching off hides the extras and
      keeps everything they recorded.
    </Quiet>
  </Group>
);
