/**
 * "More", one fold at the foot of "Start here": how it works, the three words, asking an
 * agent, the second sample world and what is off on this site. None of it is needed to start.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Heading, Stack } from '@forge/react';
import { MORE, ROVO } from '../../../shared/startWords';
import type { SwitchedOffNote } from '../../../shared/switchedOff';
import type { DemoStatus, SampleWorldId } from '../../../shared/views/start';
import { Fold } from '../../components/Fold';
import { HowItWorks } from './HowItWorks';
import { OtherWorld } from './OtherWorld';
import { SwitchedOff } from './SwitchedOff';
import { TryRovo } from './TryRovo';
import { WordsUsed } from './WordsUsed';

interface Props {
  sample: {
    status: DemoStatus;
    busy: boolean;
    canManage: boolean;
    onLoad: (world: SampleWorldId) => void;
  };
  switchedOff: SwitchedOffNote[];
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <Stack space="space.100">
    <Heading size="xxsmall" as="h4">
      {title}
    </Heading>
    {children}
  </Stack>
);

export const More = ({ sample, switchedOff }: Props) => {
  const records = sample.status.state === 'ready' ? sample.status.records : undefined;
  const fernhill = sample.status.state === 'absent' && sample.canManage;
  const summary = MORE.summary({
    agent: Boolean(records),
    fernhill,
    switchedOff: switchedOff.length > 0,
  });
  return (
    <Fold title={MORE.title} summary={summary}>
      <Stack space="space.300">
        <Part title={MORE.howItWorks}>
          <HowItWorks />
          <WordsUsed />
        </Part>
        {records ? (
          <Part title={ROVO.title}>
            <TryRovo records={records} />
          </Part>
        ) : null}
        {fernhill ? (
          <Part title={MORE.fernhill}>
            <OtherWorld {...sample} />
          </Part>
        ) : null}
        {switchedOff.length ? (
          <Part title={MORE.switchedOff(switchedOff.length)}>
            <SwitchedOff notes={switchedOff} />
          </Part>
        ) : null}
      </Stack>
    </Fold>
  );
};
