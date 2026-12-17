/** The board's lists. Each is a table, and each empty table says what would fill it. */
import React from 'react';
import { Heading, Inline, Lozenge, Stack, Text } from '@forge/react';
import { age, formatDate, incidentDate } from '../../../shared/format';
import { ENDED } from '../../../shared/historyWords';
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

/**
 * How long the promise took, against the target, and whether the cure held. One that ended on
 * Done with no deployment is held to neither: it says how it ended instead.
 */
const TookCell = ({ item }: { item: HistoryItem }) =>
  item.restricted ? (
    <Text>{NOT_SHOWN}</Text>
  ) : (
    <Stack space="space.050">
      <Text>{age(item.tookDays)}</Text>
      {item.ended ? (
        <Inline>
          <Lozenge>{ENDED[item.ended]}</Lozenge>
        </Inline>
      ) : null}
      {item.receipt ? (
        <Inline space="space.050" shouldWrap>
          <TargetVerdict receipt={item.receipt} />
          <HeldMark receipt={item.receipt} />
        </Inline>
      ) : null}
    </Stack>
  );

interface HistoryProps {
  items: HistoryItem[];
  onOpen: (soreSpotId: string) => void;
}

/** Healed and retired sore spots; those closed before Sore Spot was installed are apart. */
export const healedCount = (items: readonly HistoryItem[]): number =>
  items.filter((item) => item.ended !== 'beforeInstall').length;

/** Found already closed when Sore Spot first read the site: no date, target or verdict of ours. */
const BeforeInstallList = ({ items, onOpen }: HistoryProps) => (
  <Stack space="space.100">
    <Heading size="xsmall" as="h2">
      {ENDED.beforeInstallTitle(items.length)}
    </Heading>
    <Quiet>{ENDED.beforeInstallLine}</Quiet>
    <Table
      columns={['Incident', 'Its follow-ups', '']}
      rows={items.map((item) =>
        row(
          item.soreSpotId,
          <IncidentCell item={item} />,
          <Stack space="space.025">
            {item.healedBy.map((line) => (
              <Text key={line}>{line}</Text>
            ))}
          </Stack>,
          <OpenCell item={item} action="Open" onOpen={onOpen} />,
        ),
      )}
      empty=""
    />
  </Stack>
);

export const HistoryList = ({ items, onOpen }: HistoryProps) => {
  const before = items.filter((item) => item.ended === 'beforeInstall');
  return (
    <Stack space="space.300">
      <HealedTable items={items.filter((item) => item.ended !== 'beforeInstall')} onOpen={onOpen} />
      {before.length ? <BeforeInstallList items={before} onOpen={onOpen} /> : null}
    </Stack>
  );
};

const HealedTable = ({ items, onOpen }: HistoryProps) => (
  <Table
    columns={[
      'State',
      'Incident',
      'Ended',
      'What ended it, and the record that showed it',
      'Open for',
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
