/**
 * Incidents that keep coming back, read from the site's own history: a bar for each kind of
 * incident that happened more than once, and, beside the worst, the follow-up still open
 * that would have stopped it. The plainest proof of what an unshipped follow-up costs.
 */
import React from 'react';
import { Box, Button, HorizontalBarChart, Inline, Lozenge, Stack, Text } from '@forge/react';
import { days, formatDate, times } from '../../shared/format';
import type { RecurrenceItem, RecurrenceView } from '../../shared/views/recurrence';
import { Quiet } from './basics';
import { sunken } from './styles';

const SERIES = { open: 'Follow-up still open', none: 'No open follow-up' } as const;
const SHORT = 44;
const CHART_ROWS = 6;

const shortTitle = (title: string): string =>
  title.length > SHORT ? `${title.slice(0, SHORT - 1).trimEnd()}…` : title;

const toRows = (items: readonly RecurrenceItem[]) =>
  items.slice(0, CHART_ROWS).map((item) => ({
    kind: shortTitle(item.title),
    count: item.count,
    status: item.followUp ? SERIES.open : SERIES.none,
  }));

const ageOf = (iso: string): number =>
  Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));

/** One sentence a reliability lead can repeat in a meeting. */
const verdict = (item: RecurrenceItem): string => {
  const followUp = item.followUp;
  if (!followUp) return `${item.title}: ${times(item.count)}, last on ${formatDate(item.lastAt)}.`;
  return `“${item.title}” came back ${times(followUp.cameBackSince)} after ${followUp.key} was opened to stop it. ${followUp.key} has been open ${days(ageOf(followUp.openedAt))}.`;
};

const Worst = ({ item, onOpen }: { item: RecurrenceItem; onOpen: (id: string) => void }) => (
  <Box xcss={sunken}>
    <Inline space="space.150" alignBlock="center" spread="space-between" shouldWrap>
      <Stack space="space.050">
        <Inline space="space.075" alignBlock="center">
          <Lozenge appearance="removed" isBold>
            {`Came back ${times(item.followUp?.cameBackSince ?? item.count)}`}
          </Lozenge>
        </Inline>
        <Text>{verdict(item)}</Text>
      </Stack>
      {item.followUp ? (
        <Button
          onClick={() => item.followUp && onOpen(item.followUp.id)}
        >{`Open ${item.followUp.key}`}</Button>
      ) : null}
    </Inline>
  </Box>
);

interface Props {
  view: RecurrenceView;
  onOpenFollowUp: (followUpId: string) => void;
}

export const Recurring = ({ view, onOpenFollowUp }: Props) => {
  if (view.items.length === 0) return null;
  const withOpen = view.items.filter((item) => item.followUp).slice(0, 2);
  return (
    <Stack space="space.150">
      <HorizontalBarChart
        data={toRows(view.items)}
        xAccessor="kind"
        yAccessor="count"
        colorAccessor="status"
        colorPalette={[
          { key: SERIES.open, value: '#C9372C' },
          { key: SERIES.none, value: '#8590A2' },
        ]}
        height={Math.max(180, 44 * Math.min(view.items.length, CHART_ROWS))}
        title="Incidents that keep coming back"
        subtitle={`${times(view.repeats)} an incident here was a repeat of an earlier one`}
      />
      {withOpen.map((item) => (
        <Worst key={item.title} item={item} onOpen={onOpenFollowUp} />
      ))}
      <Quiet>
        {`Read from the ${view.scanned} most recent resolved incidents on ${formatDate(view.readAt)}. Two incidents repeat when their titles read the same once numbers and tags are taken out. Incidents with a security level are left out.`}
      </Quiet>
    </Stack>
  );
};
