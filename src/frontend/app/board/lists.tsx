/** The board's lists. Each is a table, and each empty table says what would fill it. */
import React from 'react';
import { Button, Inline, Lozenge, Stack, Text } from '@forge/react';
import { days, formatDate } from '../../../shared/format';
import { asksLine, rankLine, runIntoLine } from '../../../shared/pressureWords';
import type { HistoryItem } from '../../../shared/views/board';
import type { FollowUpPressure, WaitingItem } from '../../../shared/views/pressure';
import type { ReviewListItem } from '../../../shared/views/review';
import { EMPTY } from '../../../shared/words';
import { Person, Quiet, WorkItemLink } from '../../components/basics';
import { Mark } from '../../components/Mark';
import { Table } from '../../components/Table';
import { TargetMark } from '../../components/Target';
import { HeldMark, TargetVerdict } from '../../components/Receipt';
import { IncidentCell, NOT_SHOWN, OpenCell, row } from './cells';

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

/** The incidents a follow-up answers, and how often its kind came back since it opened. */
const IncidentsCell = ({ count, cameBack }: { count: number; cameBack?: number }) => (
  <Stack space="space.025">
    <Text>{String(count)}</Text>
    {cameBack ? <Lozenge appearance="removed">{`came back ${cameBack}×`}</Lozenge> : null}
  </Stack>
);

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
          {rankLine(pressure) ? <Quiet>{rankLine(pressure)}</Quiet> : null}
        </Stack>,
        <Stack space="space.050">
          <Text>{days(pressure.ageDays)}</Text>
          <Inline>
            <TargetMark target={pressure.target} />
          </Inline>
        </Stack>,
        <Person person={pressure.owner} />,
        <Text>{pressure.priorityName ?? '–'}</Text>,
        <IncidentsCell count={pressure.incidents} cameBack={pressure.cameBack} />,
        <Text>{String(pressure.workWaiting)}</Text>,
        <Text>{runIntoLine(pressure)}</Text>,
        <Text>{String(pressure.plansChanged)}</Text>,
      ),
    )}
    empty={EMPTY.hurtsMost}
  />
);

/** The date, the age, and a plain flag when it has waited too long. */
const WaitedFor = ({ item }: { item: WaitingItem }) => (
  <Stack space="space.025">
    <Text>{formatDate(item.since)}</Text>
    <Quiet>{days(item.ageDays)}</Quiet>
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
        <Text>{item.restricted ? NOT_SHOWN : formatDate(item.incident.occurredAt)}</Text>,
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
      <Text>{days(item.tookDays)}</Text>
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
