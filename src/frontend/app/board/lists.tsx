/** The board's lists. Each is a table, and each empty table says what would fill it. */
import React from 'react';
import { Inline, Lozenge, Stack, Text } from '@forge/react';
import { age, formatDate, incidentDate } from '../../../shared/format';
import type { HistoryItem } from '../../../shared/views/board';
import type { WaitingItem } from '../../../shared/views/pressure';
import type { ReviewListItem } from '../../../shared/views/review';
import { EMPTY } from '../../../shared/words';
import { Person, Quiet, WorkItemLink } from '../../components/basics';
import { Mark } from '../../components/Mark';
import { Table } from '../../components/Table';
import { HeldMark, TargetVerdict } from '../../components/Receipt';
import { IncidentCell, NOT_SHOWN, OpenCell, row } from './cells';

/** The date, the age, and a plain flag when it has waited too long. */
const WaitedFor = ({ item }: { item: WaitingItem }) => (
  <Stack space="space.025">
    <Text>{formatDate(item.since)}</Text>
    <Quiet>{age(item.ageDays)}</Quiet>
    {item.stale ? <Lozenge appearance="moved">Stale: look again</Lozenge> : null}
  </Stack>
);

export const WaitingList = ({ items }: { items: WaitingItem[] }) => (
  <Table
    columns={['Work that cannot go ahead', 'Waiting for', 'Since', 'Why']}
    rows={items.map((item) =>
      row(
        `${item.id}-${item.waitingFor.id}`,
        <WorkItemLink item={item} withTitle />,
        <WorkItemLink item={item.waitingFor} withTitle />,
        <WaitedFor item={item} />,
        <Text>{item.line ?? ''}</Text>,
      ),
    )}
    empty={EMPTY.waiting}
  />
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
        <Text>{item.restricted ? NOT_SHOWN : incidentDate(item.incident)}</Text>,
        <Person person={item.owner} />,
        <Text>{String(item.unfinished)}</Text>,
        <OpenCell item={item} action={action} onOpen={onOpen} />,
      ),
    )}
    empty={empty}
  />
);

/** How long the promise took, against the target, and whether the cure held. */
const TookCell = ({ item }: { item: HistoryItem }) =>
  item.restricted ? (
    <Text>{NOT_SHOWN}</Text>
  ) : (
    <Stack space="space.050">
      <Text>{age(item.tookDays)}</Text>
      {item.receipt ? (
        <Inline space="space.050" shouldWrap>
          <TargetVerdict receipt={item.receipt} />
          <HeldMark receipt={item.receipt} />
        </Inline>
      ) : null}
    </Stack>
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
      'Ended',
      'What ended it, and the record that showed it',
      'The promise took',
      '',
    ]}
    rows={items.map((item) =>
      row(
        item.soreSpotId,
        <Mark state={item.state} />,
        <IncidentCell item={item} />,
        <Text>{formatDate(item.healedAt)}</Text>,
        <Stack space="space.025">
          {item.healedBy.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </Stack>,
        <TookCell item={item} />,
        <OpenCell item={item} action="Open" onOpen={onOpen} />,
      ),
    )}
    empty={EMPTY.history}
  />
);
