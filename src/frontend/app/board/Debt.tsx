/**
 * Follow-up debt over time: sore spots not yet healed at the end of each week, and how many
 * healed in it. Read from incident dates and healings, so a new install sees its history.
 */
import React from 'react';
import { Box, Inline, LineChart, Stack, Text } from '@forge/react';
import { formatDayMonth } from '../../../shared/format';
import type { DebtPoint, HeldCount } from '../../../shared/views/receipt';
import { Quiet } from '../../components/basics';
import { Stat } from '../../components/Stat';
import { grow } from '../../components/styles';

const SERIES = { open: 'Not yet healed', healed: 'Healed that week' } as const;

const toRows = (points: readonly DebtPoint[]) =>
  points.flatMap((point) => [
    { week: formatDayMonth(point.weekEnd), count: point.open, series: SERIES.open },
    { week: formatDayMonth(point.weekEnd), count: point.healed, series: SERIES.healed },
  ]);

/** The trend in one sentence: what the chart says, for anyone who cannot see it. */
function trendLine(points: readonly DebtPoint[]): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return '';
  const healed = points.reduce((sum, point) => sum + point.healed, 0);
  const direction =
    last.open === first.open ? 'the same as' : last.open < first.open ? 'down from' : 'up from';
  return `${last.open} not yet healed now, ${direction} ${first.open} on ${formatDayMonth(first.weekEnd)}. ${healed} healed in between.`;
}

const heldNote = (held: HeldCount): string =>
  held.of === 0
    ? `Counted once a sore spot has been healed for ${held.afterDays} days.`
    : `Of ${held.of} healed at least ${held.afterDays} days ago, ${held.held} ${held.held === 1 ? 'was' : 'were'} not hurt again by a later incident on the same code. Open History for each receipt.`;

export const Debt = ({ points, held }: { points: DebtPoint[]; held: HeldCount }) => {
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
            title="Follow-up debt, week by week"
            subtitle="Sore spots not yet healed at the end of each week"
          />
          <Text size="small">{trendLine(points)}</Text>
          <Quiet>Read from incident dates and healings. Nothing is estimated.</Quiet>
        </Stack>
      </Box>
      <Stat value={`${held.held} of ${held.of}`} label="cures held" note={heldNote(held)} />
    </Inline>
  );
};
