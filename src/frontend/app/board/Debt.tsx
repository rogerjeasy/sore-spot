/**
 * Follow-up debt over time: sore spots not yet healed at the end of each week, and how many
 * healed in it. Read from incident dates and healings, so a new install sees its history.
 */
import React from 'react';
import { Box, Inline, LineChart, Stack, Text } from '@forge/react';
import type { DebtInstall } from '../../../shared/debtWords';
import { debtDay, debtNeedsYear, debtTrendLine } from '../../../shared/debtWords';
import type { DebtPoint, HeldCount } from '../../../shared/views/receipt';
import { Quiet } from '../../components/basics';
import { Stat } from '../../components/Stat';
import { grow } from '../../components/styles';

const SERIES = { open: 'Not yet healed', healed: 'Healed that week' } as const;

const toRows = (points: readonly DebtPoint[]) => {
  const withYear = debtNeedsYear(points);
  return points.flatMap((point) => [
    { week: debtDay(point.weekEnd, withYear), count: point.open, series: SERIES.open },
    { week: debtDay(point.weekEnd, withYear), count: point.healed, series: SERIES.healed },
  ]);
};

const heldNote = (held: HeldCount): string =>
  held.of === 0
    ? `Counted once a sore spot has been healed for ${held.afterDays} days.`
    : `Of ${held.of} healed at least ${held.afterDays} days ago, ${held.held} ${held.held === 1 ? 'was' : 'were'} not hurt again by a later incident on the same code. Each one is on the Healed tab.`;

interface Props {
  points: DebtPoint[];
  held: HeldCount;
  /** On a site's own records: what the Healed tab counts as closed before install. */
  install?: DebtInstall;
}

export const Debt = ({ points, held, install }: Props) => {
  if (points.length < 4) return null;
  return (
    <Inline space="space.200" shouldWrap rowSpace="space.200" alignBlock="start">
      <Box xcss={grow}>
        <Stack space="space.100">
          <LineChart
            data={toRows(points)}
            xAccessor="week"
            yAccessor="count"
            colorAccessor="series"
            height={240}
            title="Not yet healed, week by week"
            subtitle="Sore spots not yet healed at the end of each week"
          />
          <Text size="small">{debtTrendLine(points, install)}</Text>
          <Quiet>Read from incident dates and healings. Nothing is estimated.</Quiet>
        </Stack>
      </Box>
      <Stat value={`${held.held} of ${held.of}`} label="fixes held" note={heldNote(held)} />
    </Inline>
  );
};
