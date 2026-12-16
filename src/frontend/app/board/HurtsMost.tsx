/**
 * The ranked list of unfinished follow-ups. A count that is zero on every row is said once,
 * in a sentence, instead of filling a column of zeros.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Button, Inline, Link, Lozenge, Stack, Text } from '@forge/react';
import { age } from '../../../shared/format';
import { asksLine, rankLine, runIntoLine } from '../../../shared/pressureWords';
import type { FollowUpPressure } from '../../../shared/views/pressure';
import { EMPTY, LABEL, SENTENCE, zeroColumnsLine } from '../../../shared/words';
import { Person, Quiet, WorkItemLink } from '../../components/basics';
import { Table } from '../../components/Table';
import { TargetMark } from '../../components/Target';
import { row } from './cells';

interface CellProps {
  pressure: FollowUpPressure;
  /** Said once above the table instead, when every row is the same. */
  allProposed: boolean;
  onOpen: (id: string) => void;
}

const FollowUpCell = ({ pressure, allProposed, onOpen }: CellProps) => (
  <Stack space="space.050">
    <WorkItemLink item={pressure.followUp} withTitle />
    <Inline space="space.075" alignBlock="center" shouldWrap>
      {pressure.proposedOnly && !allProposed ? <Lozenge>{LABEL.notYetReviewed}</Lozenge> : null}
      {pressure.declined ? <Lozenge>Closed without being done</Lozenge> : null}
      <Button appearance="subtle" spacing="compact" onClick={() => onOpen(pressure.followUp.id)}>
        See its pressure
      </Button>
    </Inline>
    {asksLine(pressure) ? <Quiet>{asksLine(pressure)}</Quiet> : null}
    {rankLine(pressure) ? <Quiet>{rankLine(pressure)}</Quiet> : null}
  </Stack>
);

/** The incidents a follow-up answers, and how often its kind came back since it opened. */
const IncidentsCell = ({ count, cameBack }: { count: number; cameBack?: number }) => (
  <Stack space="space.025">
    <Text>{String(count)}</Text>
    {cameBack ? <Lozenge appearance="removed">{`came back ${cameBack}×`}</Lozenge> : null}
  </Stack>
);

const OpenCell = ({ pressure }: { pressure: FollowUpPressure }) => (
  <Stack space="space.050">
    <Text>{age(pressure.ageDays)}</Text>
    <Inline>
      <TargetMark target={pressure.target} />
    </Inline>
  </Stack>
);

interface Column {
  title: string;
  cell: (pressure: FollowUpPressure) => ReactNode;
  /** A count column: hidden when it is zero on every row. */
  count?: (pressure: FollowUpPressure) => number;
}

const COUNTS: Column[] = [
  {
    title: 'Work waiting',
    cell: (p) => <Text>{String(p.workWaiting)}</Text>,
    count: (p) => p.workWaiting,
  },
  {
    title: 'Times hit (30 days)',
    cell: (p) => <Text>{runIntoLine(p)}</Text>,
    count: (p) => p.runInto,
  },
  {
    title: 'Plans changed',
    cell: (p) => <Text>{String(p.plansChanged)}</Text>,
    count: (p) => p.plansChanged,
  },
];

const isAllZero = (column: Column, rows: readonly FollowUpPressure[]): boolean =>
  column.count !== undefined && rows.every((pressure) => column.count?.(pressure) === 0);

/** Times hit is zero everywhere: nothing has been checked yet. Otherwise, name what is left out. */
const ZeroLine = ({ rows }: { rows: FollowUpPressure[] }) => {
  const zero = COUNTS.filter((column) => isAllZero(column, rows));
  if (rows.length === 0 || zero.length === 0) return null;
  const runInto = COUNTS[1] as Column;
  return (
    <Text>
      {zero.includes(runInto)
        ? SENTENCE.nobodyRanIntoYet
        : zeroColumnsLine(zero.map((column) => column.title))}
    </Text>
  );
};

interface Props {
  rows: FollowUpPressure[];
  onOpen: (id: string) => void;
  /** Jira's own search, sorted by the two pressure fields. */
  backlogSearch?: string;
}

/** The same ranking, outside Sore Spot: any backlog, filter or JQL can sort by it. */
const InJira = ({ href }: { href?: string }) =>
  href ? (
    <Text>
      <Link href={href} openNewTab>
        {SENTENCE.sortedInJira}
      </Link>
    </Text>
  ) : null;

export const HurtsMost = ({ rows, onOpen, backlogSearch }: Props) => {
  const allProposed = rows.length > 1 && rows.every((pressure) => pressure.proposedOnly);
  const counts = COUNTS.filter((column) => !isAllZero(column, rows));
  const columns: Column[] = [
    { title: 'Rank', cell: (p) => <Text weight="bold">{String(p.rank)}</Text> },
    {
      title: 'Follow-up',
      cell: (p) => <FollowUpCell pressure={p} allProposed={allProposed} onOpen={onOpen} />,
    },
    { title: 'Open', cell: (p) => <OpenCell pressure={p} /> },
    { title: 'Owner', cell: (p) => <Person person={p.owner} /> },
    { title: 'Label', cell: (p) => <Text>{p.priorityName ?? '–'}</Text> },
    {
      title: 'Incidents',
      cell: (p) => <IncidentsCell count={p.incidents} cameBack={p.cameBack} />,
    },
    ...counts,
  ];
  return (
    <Stack space="space.100">
      {allProposed ? <Text>{SENTENCE.noneReviewedYet}</Text> : null}
      <ZeroLine rows={rows} />
      <Table
        columns={columns.map((column) => column.title)}
        rows={rows.map((pressure) =>
          row(pressure.followUp.id, ...columns.map((column) => column.cell(pressure))),
        )}
        empty={EMPTY.hurtsMost}
      />
      {rows.length > 0 ? <InJira href={backlogSearch} /> : null}
    </Stack>
  );
};
