/**
 * "What hurts most" on a Jira dashboard: the first rows of the board's Ranked tab, by the same
 * published rule. A reliability lead sees the cost of unfinished follow-ups beside the
 * team's other numbers, without opening Sore Spot.
 */
import React from 'react';
import { Button, Inline, Stack, Text, useProductContext } from '@forge/react';
import { gadgetTotalsLine } from '../../shared/pressureWords';
import type { GadgetView } from '../../shared/views/board';
import { EMPTY, SENTENCE } from '../../shared/words';
import { call } from '../api';
import { Loading, Problem, Quiet, SampleTag } from '../components/basics';
import { Disclosure } from '../components/Disclosure';
import { useLoad } from '../hooks/useLoad';
import { useOpenAppPage } from '../hooks/useOpenAppPage';
import { useViewerClock } from '../hooks/useViewerClock';
import { ROUTE } from '../links';
import { gadgetSettingNote, gadgetWorld } from '../../shared/gadgetConfig';
import { PressureRow } from './PressureRow';

const ROWS = 5;

const Totals = ({ view }: { view: GadgetView }) => (
  <Inline space="space.100" alignBlock="center" spread="space-between" shouldWrap>
    <Text weight="semibold">{gadgetTotalsLine(view.numbers)}</Text>
    <SampleTag world={view.world} />
  </Inline>
);

const Rows = ({ view }: { view: GadgetView }) =>
  view.top.length === 0 ? (
    <Text>{EMPTY.hurtsMost}</Text>
  ) : (
    <Stack space="space.150">
      {view.top.map((pressure, index) => (
        <PressureRow
          key={pressure.followUp.id}
          pressure={pressure}
          reason={view.reasons?.[index]}
        />
      ))}
    </Stack>
  );

export const Gadget = () => {
  useViewerClock();
  const open = useOpenAppPage();
  const context = useProductContext();
  const world = gadgetWorld(context);
  const { data, error, loading } = useLoad(
    () => (context ? call('getHurtsMost', { limit: ROWS, world }) : new Promise<never>(() => {})),
    `${Boolean(context)}:${world ?? 'auto'}`,
  );
  if (loading && !data) return <Loading label="Counting" />;
  if (!data) return <Problem message={error} />;
  return (
    <Stack space="space.200">
      <Totals view={data} />
      {gadgetSettingNote(data) ? <Quiet>{gadgetSettingNote(data)}</Quiet> : null}
      <Rows view={data} />
      <Disclosure what="how this is ranked">
        <Quiet>{SENTENCE.rankingRule}</Quiet>
      </Disclosure>
      <Inline>
        <Button spacing="compact" onClick={() => open(`${ROUTE.board}?world=${data.world}`)}>
          Open Follow-ups in Sore Spot
        </Button>
      </Inline>
    </Stack>
  );
};
