/** The rules beyond the defaults: the weekly digest, the model's drafts, and silent files. */
import React from 'react';
import { Quiet } from '../components/basics';
import type { Option } from '../components/Choice';
import { Choice } from '../components/Choice';
import { Names } from './fields';
import type { PartProps } from './Group';
import { Group } from './Group';

type OnOff = 'on' | 'off';
const ON_OFF: ReadonlyArray<Option<OnOff>> = [
  { label: 'On', value: 'on' },
  { label: 'Off', value: 'off' },
];
const CAPS: ReadonlyArray<Option<string>> = ['1', '2', '3', '5', '10'].map((value) => ({
  label: `${value} per sore spot`,
  value,
}));

const MODEL_CLASSES: ReadonlyArray<Option<'haiku' | 'sonnet'>> = [
  { label: 'Haiku: quick and least costly', value: 'haiku' },
  { label: 'Sonnet: more careful, costs more', value: 'sonnet' },
];

const onOff = (value: boolean): OnOff => (value ? 'on' : 'off');

export const Extras = ({ team, isDisabled, change }: PartProps) => (
  <Group
    title="Digest, drafts and silent files"
    summary="The weekly email, model drafts of a card’s words, and files that never match."
  >
    <Choice
      id="weekly-digest"
      label="The weekly digest"
      options={ON_OFF}
      value={onOff(team.weeklyDigest)}
      isDisabled={isDisabled}
      onChange={(value) => change({ weeklyDigest: value === 'on' })}
    />
    <Quiet>
      Once a week, each follow-up whose code was hit, or that work waits for, tells its assignee and
      watchers its week, by Jira’s own email. At most twenty, the top of the ranking.
    </Quiet>
    <Choice
      id="drafting"
      label="Drafts of a card’s words by Forge’s model"
      options={ON_OFF}
      value={onOff(team.drafting.on)}
      isDisabled={isDisabled}
      onChange={(value) => change({ drafting: { ...team.drafting, on: value === 'on' } })}
    />
    <Choice
      id="drafting-cap"
      label="At most"
      options={CAPS}
      value={String(team.drafting.perSoreSpot)}
      isDisabled={isDisabled || !team.drafting.on}
      onChange={(value) => change({ drafting: { ...team.drafting, perSoreSpot: Number(value) } })}
    />
    <Choice
      id="drafting-model"
      label="The kind of model"
      options={MODEL_CLASSES}
      value={team.drafting.modelClass}
      isDisabled={isDisabled || !team.drafting.on}
      onChange={(modelClass) => change({ drafting: { ...team.drafting, modelClass } })}
    />
    <Quiet>
      A draft is only a start: the owner edits and approves every word. Each draft is one call to
      Forge’s model, billed to this app; the cap bounds the cost.
    </Quiet>
    <Names
      id="silent-files"
      label="Files that say nothing"
      hint="Glob patterns, such as **/package-lock.json. They never match a sore spot and are never proposed."
      values={team.silentFiles}
      isDisabled={isDisabled}
      onChange={(silentFiles) => change({ silentFiles })}
    />
  </Group>
);
