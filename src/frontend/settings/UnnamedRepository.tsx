/** Whether a repository's own pairing may heal a sore spot whose places name no repository. */
import React from 'react';
import { Quiet } from '../components/basics';
import type { Option } from '../components/Choice';
import { Choice } from '../components/Choice';
import type { PartProps } from './Group';

const REACH: ReadonlyArray<Option<'off' | 'on'>> = [
  { label: 'Only sore spots whose places name that repository', value: 'off' },
  { label: 'Also sore spots whose places name no repository', value: 'on' },
];

export const UnnamedRepository = ({ team, isDisabled, change }: PartProps) => (
  <>
    <Choice
      id="unnamed-repository-reports"
      label="Which sore spots a repository’s pipeline may heal"
      options={REACH}
      value={team.unnamedRepositoryReports ? 'on' : 'off'}
      isDisabled={isDisabled}
      onChange={(value) => change({ unnamedRepositoryReports: value === 'on' })}
    />
    <Quiet>
      A pairing for one repository reports that repository’s deployments. Off, it never heals a sore
      spot whose places name no repository, so one paired repository cannot heal another’s. The
      owner can name the repository at review instead.
    </Quiet>
  </>
);
