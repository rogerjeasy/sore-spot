/**
 * The ranked list of unfinished follow-ups. A count that is zero on every row is not drawn:
 * no column of zeros, and no sentence about it either.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Button, Inline, Link, Lozenge, Stack, Text } from '@forge/react';
import { age } from '../../../shared/format';
import { matchedByTitle, RANK_LINK, runIntoLine } from '../../../shared/pressureWords';
import type { FollowUpPressure } from '../../../shared/views/pressure';
import { EMPTY, LABEL, PAIR_BUTTON, SENTENCE } from '../../../shared/words';
import { Person, Quiet, WorkItemLink } from '../../components/basics';
import { Table } from '../../components/Table';
import { TargetMark } from '../../components/Target';
import { Assign } from './Assign';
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
        {RANK_LINK.here(pressure.followUp.key)}
      </Button>
      <Assign followUpId={pressure.followUp.id} itemKey={pressure.followUp.key} />
    </Inline>
  </Stack>
);

/**
 * The incidents a follow-up answers, and how often its kind came back since it opened, with
 * how that was matched: by title, and with a doubt when it may be one alert repeating.
 */
const IncidentsCell = ({ pressure }: { pressure: FollowUpPressure }) => (
  <Stack space="space.025">
    <Text weight="semibold">{String(pressure.incidents)}</Text>
    {pressure.cameBack ? (
      <>
        <Inline>
          <Lozenge appearance="removed">{`came back ${pressure.cameBack}×`}</Lozenge>
        </Inline>
        <Quiet>{matchedByTitle(pressure.cameBackAlertLike)}</Quiet>
      </>
    ) : null}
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

/** The count first, in bold, and who did it under it, so the numbers line up down the column. */
const HitCell = ({ pressure }: { pressure: FollowUpPressure }) => {
  const [count, ...by] = runIntoLine(pressure).split(', ');
  return (
    <Inline space="space.075" alignBlock="baseline" shouldWrap>
      <Text weight="semibold">{count}</Text>
      {by.length ? <Quiet>{by.join(', ')}</Quiet> : null}
    </Inline>
  );
};

interface Column {
  title: string;
  cell: (pressure: FollowUpPressure) => ReactNode;
  /** A count column: hidden when it is zero on every row. */
  count?: (pressure: FollowUpPressure) => number;
  width?: number;
}

const COUNTS: Column[] = [
  {
    title: 'Work waiting',
    cell: (p) => <Text weight="semibold">{String(p.workWaiting)}</Text>,
    count: (p) => p.workWaiting,
  },
  {
    title: 'Times hit (30 days)',
    cell: (p) => <HitCell pressure={p} />,
    count: (p) => p.runInto,
  },
  {
    title: 'Plans changed',
    cell: (p) => <Text weight="semibold">{String(p.plansChanged)}</Text>,
    count: (p) => p.plansChanged,
  },
];

const isAllZero = (column: Column, rows: readonly FollowUpPressure[]): boolean =>
  column.count !== undefined && rows.every((pressure) => column.count?.(pressure) === 0);

/** On a site's own records, nothing hit yet: hits come from a paired code host. */
const NothingHitOnSite = ({ onPair }: { onPair?: () => void }) => (
  <Stack space="space.075">
    <Text>{SENTENCE.nobodyHitYetOnSite}</Text>
    {onPair ? (
      <Inline>
        <Button appearance="primary" onClick={onPair}>
          {PAIR_BUTTON}
        </Button>
      </Inline>
    ) : null}
  </Stack>
);

interface ZeroLineProps {
  rows: FollowUpPressure[];
  same?: string;
  onPair?: () => void;
}

/**
 * Times hit is zero everywhere: nothing has been checked yet, which is worth saying. Any other
 * column at zero on every row is simply not drawn.
 */
const ZeroLine = ({ rows, same, onPair }: ZeroLineProps) => {
  const runInto = COUNTS[1] as Column;
  if (rows.length && isAllZero(runInto, rows))
    return rows[0]?.world === 'real' ? (
      <NothingHitOnSite onPair={onPair} />
    ) : (
      <Text>{SENTENCE.nobodyRanIntoYet}</Text>
    );
  return same ? <Quiet>{same}</Quiet> : null;
};

interface Props {
  rows: FollowUpPressure[];
  onOpen: (id: string) => void;
  /** Jira's own search, sorted by the two pressure fields. */
  backlogSearch?: string;
  /** Goes to pairing a code host, offered when nothing on the site's own records was hit. */
  onPair?: () => void;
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

/** A column that says the same on every row is said once, above the table, instead. */
const noOwner = (rows: readonly FollowUpPressure[]): boolean =>
  rows.length > 1 && rows.every((pressure) => !pressure.owner?.name && !pressure.owner?.accountId);

const oneIncidentEach = (rows: readonly FollowUpPressure[]): boolean =>
  rows.length > 1 && rows.every((pressure) => pressure.incidents === 1 && !pressure.cameBack);

const sameOnEveryRow = (rows: readonly FollowUpPressure[]): string | undefined => {
  const said = [
    noOwner(rows) ? 'none has an owner' : '',
    oneIncidentEach(rows) ? 'each answers one incident' : '',
  ].filter(Boolean);
  return said.length ? `Of these follow-ups, ${said.join(', and ')}.` : undefined;
};

export const HurtsMost = ({ rows, onOpen, backlogSearch, onPair }: Props) => {
  const allProposed = rows.length > 1 && rows.every((pressure) => pressure.proposedOnly);
  const counts = COUNTS.filter((column) => !isAllZero(column, rows));
  const columns: Column[] = [
    { title: 'Rank', cell: (p) => <Text weight="bold">{String(p.rank)}</Text>, width: 5 },
    {
      title: 'Follow-up',
      cell: (p) => <FollowUpCell pressure={p} allProposed={allProposed} onOpen={onOpen} />,
      width: 42,
    },
    { title: 'Open', cell: (p) => <OpenCell pressure={p} /> },
    ...(noOwner(rows)
      ? []
      : [{ title: 'Owner', cell: (p: FollowUpPressure) => <Person person={p.owner} /> }]),
    { title: 'Label', cell: (p) => <Text>{p.priorityName ?? '–'}</Text> },
    ...(oneIncidentEach(rows)
      ? []
      : [
          {
            title: 'Incidents',
            cell: (p: FollowUpPressure) => <IncidentsCell pressure={p} />,
          },
        ]),
    ...counts,
  ];
  const same = sameOnEveryRow(rows);
  return (
    <Stack space="space.100">
      {allProposed ? <Text>{SENTENCE.noneReviewedYet}</Text> : null}
      <ZeroLine rows={rows} same={same} onPair={onPair} />
      <Table
        columns={columns.map((column) => column.title)}
        widths={columns.map((column) => column.width)}
        rows={rows.map((pressure) =>
          row(pressure.followUp.id, ...columns.map((column) => column.cell(pressure))),
        )}
        empty={EMPTY.hurtsMost}
      />
      {rows.length > 0 ? <InJira href={backlogSearch} /> : null}
    </Stack>
  );
};
