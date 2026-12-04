/** The board's lists. Each is a table, and each empty table says what would fill it. */
import React from 'react';
import { Button, DynamicTable, Inline, Lozenge, Stack, Text } from '@forge/react';
import { days, formatDate, plural } from '../../../shared/format';
import type { HistoryItem } from '../../../shared/views/board';
import type { FollowUpPressure, WaitingItem } from '../../../shared/views/pressure';
import type { ReviewListItem } from '../../../shared/views/review';
import { EMPTY } from '../../../shared/words';
import { EmptyLine, Person, Quiet, WorkItemLink } from '../../components/basics';
import { Mark } from '../../components/Mark';

type Cell = { key: string; content: React.ReactNode };
const head = (...titles: string[]) => ({
  cells: titles.map((title) => ({ key: title, content: title })),
});
const row = (key: string, ...contents: React.ReactNode[]) => ({
  key,
  cells: contents.map((content, index): Cell => ({ key: `${key}-${index}`, content })),
});

const FollowUpCell = ({
  pressure,
  onOpen,
}: {
  pressure: FollowUpPressure;
  onOpen: (id: string) => void;
}) => (
  <Stack space="space.050">
    <WorkItemLink item={pressure.followUp} withTitle />
    <Inline space="space.075" alignBlock="center" shouldWrap>
      {pressure.proposedOnly ? <Lozenge>Not yet reviewed</Lozenge> : null}
      {pressure.declined ? <Lozenge>Closed without being done</Lozenge> : null}
      <Button appearance="subtle" spacing="compact" onClick={() => onOpen(pressure.followUp.id)}>
        Open its pressure
      </Button>
    </Inline>
  </Stack>
);

const asksLine = (pressure: FollowUpPressure): string =>
  pressure.agentsMustAskIn > 0
    ? `Deploy it and agents no longer need to ask in ${plural(pressure.agentsMustAskIn, 'place')}.`
    : '';

export const HurtsMost = ({
  rows,
  onOpen,
}: {
  rows: FollowUpPressure[];
  onOpen: (id: string) => void;
}) => (
  <DynamicTable
    head={head(
      'Rank',
      'Follow-up',
      'Open',
      'Owner',
      'Label',
      'Incidents',
      'Work waiting',
      'Run into (30 days)',
      'Plans changed',
    )}
    rows={rows.map((pressure) =>
      row(
        pressure.followUp.id,
        <Text weight="bold">{String(pressure.rank)}</Text>,
        <Stack space="space.050">
          <FollowUpCell pressure={pressure} onOpen={onOpen} />
          {asksLine(pressure) ? <Quiet>{asksLine(pressure)}</Quiet> : null}
          {pressure.labelCheck ? (
            <Quiet>{`Ranked ${pressure.rank} of ${pressure.of}. ${pressure.labelCheck}`}</Quiet>
          ) : null}
        </Stack>,
        <Text>{days(pressure.ageDays)}</Text>,
        <Person person={pressure.owner} />,
        <Text>{pressure.priorityName ?? '–'}</Text>,
        <Text>{String(pressure.incidents)}</Text>,
        <Text>{String(pressure.workWaiting)}</Text>,
        <Text>{`${pressure.runInto}, by ${pressure.byPeople} people and ${plural(pressure.byAgents, 'agent')}`}</Text>,
        <Text>{String(pressure.plansChanged)}</Text>,
      ),
    )}
    emptyView={<EmptyLine>{EMPTY.hurtsMost}</EmptyLine>}
  />
);

export const WaitingList = ({ items }: { items: WaitingItem[] }) => (
  <DynamicTable
    head={head('Work that cannot go ahead', 'Waiting for', 'Since', 'Why')}
    rows={items.map((item) =>
      row(
        `${item.id}-${item.waitingFor.id}`,
        <WorkItemLink item={item} withTitle />,
        <WorkItemLink item={item.waitingFor} withTitle />,
        <Text>{formatDate(item.since)}</Text>,
        <Text>{item.line ?? ''}</Text>,
      ),
    )}
    emptyView={<EmptyLine>{EMPTY.waiting}</EmptyLine>}
  />
);

interface SoreSpotListProps {
  items: ReviewListItem[];
  empty: string;
  action: string;
  onOpen: (soreSpotId: string) => void;
}

export const SoreSpotList = ({ items, empty, action, onOpen }: SoreSpotListProps) => (
  <DynamicTable
    head={head('State', 'Incident', 'Date', 'Owner', 'Unfinished follow-ups', '')}
    rows={items.map((item) =>
      row(
        item.soreSpotId,
        <Mark state={item.state} />,
        <WorkItemLink item={item.incident} withTitle />,
        <Text>{formatDate(item.incident.occurredAt)}</Text>,
        <Person person={item.owner} />,
        <Text>{String(item.unfinished)}</Text>,
        <Button spacing="compact" onClick={() => onOpen(item.soreSpotId)}>
          {action}
        </Button>,
      ),
    )}
    emptyView={<EmptyLine>{empty}</EmptyLine>}
  />
);

export const HistoryList = ({
  items,
  onOpen,
}: {
  items: HistoryItem[];
  onOpen: (soreSpotId: string) => void;
}) => (
  <DynamicTable
    head={head(
      'State',
      'Incident',
      'Healed',
      'What healed it, and the record that showed it',
      'The promise took',
      '',
    )}
    rows={items.map((item) =>
      row(
        item.soreSpotId,
        <Mark state="healed" />,
        <WorkItemLink item={item.incident} withTitle />,
        <Text>{formatDate(item.healedAt)}</Text>,
        <Stack space="space.025">
          {item.healedBy.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </Stack>,
        <Text>{days(item.tookDays)}</Text>,
        <Button spacing="compact" appearance="subtle" onClick={() => onOpen(item.soreSpotId)}>
          Open
        </Button>,
      ),
    )}
    emptyView={<EmptyLine>{EMPTY.history}</EmptyLine>}
  />
);
