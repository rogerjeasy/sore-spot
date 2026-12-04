/** The board's lists. Each is a table, and each empty table says what would fill it. */
import React from 'react';
import { Button, Inline, Lozenge, Stack, Text } from '@forge/react';
import { days, formatDate, plural } from '../../../shared/format';
import type { HistoryItem } from '../../../shared/views/board';
import type { FollowUpPressure, WaitingItem } from '../../../shared/views/pressure';
import type { ReviewListItem } from '../../../shared/views/review';
import { EMPTY } from '../../../shared/words';
import { Person, Quiet, WorkItemLink } from '../../components/basics';
import { Mark } from '../../components/Mark';
import type { TableRow } from '../../components/Table';
import { Table } from '../../components/Table';

const row = (key: string, ...cells: React.ReactNode[]): TableRow => ({ key, cells });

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
        See its pressure
      </Button>
    </Inline>
  </Stack>
);

const asksLine = (pressure: FollowUpPressure): string =>
  pressure.agentsMustAskIn > 0
    ? `Deploy it and agents no longer need to ask in ${plural(pressure.agentsMustAskIn, 'place')}.`
    : '';

const runIntoLine = (pressure: FollowUpPressure): string =>
  pressure.runInto === 0
    ? '0'
    : `${pressure.runInto}, by ${plural(pressure.byPeople, 'person', 'people')} and ${plural(pressure.byAgents, 'agent')}`;

export const HurtsMost = ({
  rows,
  onOpen,
}: {
  rows: FollowUpPressure[];
  onOpen: (id: string) => void;
}) => (
  <Table
    columns={[
      'Rank',
      'Follow-up',
      'Open',
      'Owner',
      'Label',
      'Incidents',
      'Work waiting',
      'Run into (30 days)',
      'Plans changed',
    ]}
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
        <Text>{runIntoLine(pressure)}</Text>,
        <Text>{String(pressure.plansChanged)}</Text>,
      ),
    )}
    empty={EMPTY.hurtsMost}
  />
);

export const WaitingList = ({ items }: { items: WaitingItem[] }) => (
  <Table
    columns={['Work that cannot go ahead', 'Waiting for', 'Since', 'Why']}
    rows={items.map((item) =>
      row(
        `${item.id}-${item.waitingFor.id}`,
        <WorkItemLink item={item} withTitle />,
        <WorkItemLink item={item.waitingFor} withTitle />,
        <Text>{formatDate(item.since)}</Text>,
        <Text>{item.line ?? ''}</Text>,
      ),
    )}
    empty={EMPTY.waiting}
  />
);

const NOT_SHOWN = '–';

/** A sore spot the viewer may read links to its incident. One they may not says whom to ask. */
const IncidentCell = ({ item }: { item: ReviewListItem }) =>
  item.restricted ? (
    <Stack space="space.025">
      <Text>{item.incident.title}</Text>
      <Quiet>{`Only people who may see the incident can read this. Ask ${item.team}.`}</Quiet>
    </Stack>
  ) : (
    <WorkItemLink item={item.incident} withTitle />
  );

interface OpenProps {
  item: ReviewListItem;
  action: string;
  onOpen: (soreSpotId: string) => void;
}

const OpenCell = ({ item, action, onOpen }: OpenProps) =>
  item.restricted ? null : (
    <Button spacing="compact" appearance="subtle" onClick={() => onOpen(item.soreSpotId)}>
      {action}
    </Button>
  );

interface SoreSpotListProps {
  items: ReviewListItem[];
  empty: string;
  action: string;
  onOpen: (soreSpotId: string) => void;
}

export const SoreSpotList = ({ items, empty, action, onOpen }: SoreSpotListProps) => (
  <Table
    columns={['State', 'Incident', 'Date', 'Owner', 'Unfinished follow-ups', '']}
    rows={items.map((item) =>
      row(
        item.soreSpotId,
        <Mark state={item.state} />,
        <IncidentCell item={item} />,
        <Text>{item.restricted ? NOT_SHOWN : formatDate(item.incident.occurredAt)}</Text>,
        <Person person={item.owner} />,
        <Text>{String(item.unfinished)}</Text>,
        <OpenCell item={item} action={action} onOpen={onOpen} />,
      ),
    )}
    empty={empty}
  />
);

export const HistoryList = ({
  items,
  onOpen,
}: {
  items: HistoryItem[];
  onOpen: (soreSpotId: string) => void;
}) => (
  <Table
    columns={[
      'State',
      'Incident',
      'Healed',
      'What healed it, and the record that showed it',
      'The promise took',
      '',
    ]}
    rows={items.map((item) =>
      row(
        item.soreSpotId,
        <Mark state="healed" />,
        <IncidentCell item={item} />,
        <Text>{formatDate(item.healedAt)}</Text>,
        <Stack space="space.025">
          {item.healedBy.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </Stack>,
        <Text>{item.restricted ? NOT_SHOWN : days(item.tookDays)}</Text>,
        <OpenCell item={item} action="Open" onOpen={onOpen} />,
      ),
    )}
    empty={EMPTY.history}
  />
);
