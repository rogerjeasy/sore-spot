/**
 * Incidents that keep coming back, read from the site's own history. The kinds that still
 * have an unfinished follow-up lead, with the follow-up still promised for them; kinds
 * nobody promised to fix are folded into one line, so helpdesk noise does not lead.
 */
import React, { useState } from 'react';
import { Box, Button, HorizontalBarChart, Inline, Lozenge, Stack, Text } from '@forge/react';
import { age, formatDate, plural, times } from '../../shared/format';
import { cameBackLine } from '../../shared/cameBackWords';
import { chartLabel, fullTitlesLine, RECURRING_CHART } from '../../shared/startWords';
import type { RecurrenceItem, RecurrenceView } from '../../shared/views/recurrence';
import { Quiet } from './basics';
import { sunken } from './styles';

const CHART_ROWS = 6;

/** Separate days it came back since its follow-up opened; every incident on an older reading. */
const cameBack = (item: RecurrenceItem): number =>
  item.followUp?.episodesSince ?? item.followUp?.cameBackSince ?? 0;

/** The counts as the words want them: separate days, with every incident beside them. */
const sinceOpened = (item: RecurrenceItem) => ({
  cameBack: cameBack(item),
  cameBackAlerts:
    item.followUp?.episodesSince === undefined ? undefined : item.followUp.cameBackSince,
  cameBackAlertLike: item.alertLike,
});

const overall = (item: RecurrenceItem) => ({
  cameBack: item.episodes ?? item.count,
  cameBackAlerts: item.episodes === undefined ? undefined : item.count,
  cameBackAlertLike: item.alertLike,
});

const toRows = (items: readonly RecurrenceItem[]) =>
  items.slice(0, CHART_ROWS).map((item) => ({
    kind: chartLabel(item.title),
    count: cameBack(item),
    series: RECURRING_CHART.series,
  }));

const ageOf = (iso: string): number =>
  Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));

/** One sentence a reliability lead can repeat in a meeting. */
const verdict = (item: RecurrenceItem): string => {
  const followUp = item.followUp;
  if (!followUp) return `${item.title}: ${times(item.count)}, last on ${formatDate(item.lastAt)}.`;
  const said = cameBackLine(sinceOpened(item), ` after ${followUp.key} was opened to stop it`);
  return `“${item.title}” ${said}. ${followUp.key} has been open ${age(ageOf(followUp.openedAt))}.`;
};

const Worst = ({ item, onOpen }: { item: RecurrenceItem; onOpen: (id: string) => void }) => (
  <Box xcss={sunken}>
    <Inline space="space.150" alignBlock="center" spread="space-between" shouldWrap>
      <Stack space="space.050">
        <Inline space="space.075" alignBlock="center">
          <Lozenge appearance="removed" isBold>
            {item.followUp?.episodesSince === undefined
              ? `Came back ${times(cameBack(item))}`
              : `Came back on ${plural(cameBack(item), 'day')}`}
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

/** Kinds that came back with nobody's promise attached: one line, opened on request. */
const Others = ({ items, count }: { items: RecurrenceItem[]; count: number }) => {
  const [open, setOpen] = useState(false);
  if (count === 0) return null;
  const line = `${plural(count, 'other kind')} of incident came back with no follow-up linked.`;
  return (
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="baseline" shouldWrap>
        <Quiet>{line}</Quiet>
        {items.length ? (
          <Button appearance="subtle" spacing="compact" onClick={() => setOpen(!open)}>
            {open ? 'Hide them' : 'Show them'}
          </Button>
        ) : null}
      </Inline>
      {open
        ? items.map((item) => (
            <Quiet key={item.title}>{`${item.title}: ${cameBackLine(overall(item))}`}</Quiet>
          ))
        : null}
    </Stack>
  );
};

interface Props {
  view: RecurrenceView;
  onOpenFollowUp: (followUpId: string) => void;
}

export const Recurring = ({ view, onOpenFollowUp }: Props) => {
  const lead = view.items.filter((item) => item.followUp && cameBack(item) > 0);
  const others = view.items.filter((item) => !item.followUp);
  const otherCount = view.withoutFollowUp ?? others.length;
  if (lead.length === 0 && otherCount === 0) return null;
  const fullTitles = fullTitlesLine(lead.slice(0, CHART_ROWS).map((item) => item.title));
  return (
    <Stack space="space.150">
      {lead.length ? (
        <HorizontalBarChart
          data={toRows(lead)}
          xAccessor="kind"
          yAccessor="count"
          colorAccessor="series"
          colorPalette={[{ key: RECURRING_CHART.series, value: '#C9372C' }]}
          // Title, subtitle, legend and axis take about 140px; below that the bars get no room.
          height={140 + 48 * Math.min(lead.length, CHART_ROWS)}
          title="Incidents that came back while their follow-up was unfinished"
          subtitle="Each bar counts the separate days it came back after the follow-up was opened"
        />
      ) : null}
      {fullTitles ? <Quiet>{fullTitles}</Quiet> : null}
      {lead.slice(0, 2).map((item) => (
        <Worst key={item.title} item={item} onOpen={onOpenFollowUp} />
      ))}
      <Others items={others} count={otherCount} />
      <Quiet>
        {`From the ${view.scanned} most recent resolved incidents, read ${formatDate(view.readAt)}. Titles match once numbers and tags are taken out. Restricted incidents are left out.`}
      </Quiet>
    </Stack>
  );
};
