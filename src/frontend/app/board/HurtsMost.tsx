/**
 * The ranked list of unfinished follow-ups. Its columns are the same on every board, a site's
 * own or a sample's; a count at zero leaves its cell empty, and a column empty on every row
 * is left out.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Button, Inline, Link, Lozenge, Pressable, Stack, Text, xcss } from '@forge/react';
import { age } from '../../../shared/format';
import { CAME_BACK_ROWS, cameBackShort } from '../../../shared/cameBackWords';
import { runIntoLine } from '../../../shared/pressureWords';
import { TO_REVIEW } from '../../../shared/reviewWords';
import { reviewNewSoreSpots } from '../../../shared/startWords';
import {
  aheadByAgeLine,
  aheadByAgeOnly,
  countCell,
  rankedColumns,
  sameTitleLine,
} from '../../../shared/tableWords';
import type { FollowUpPressure } from '../../../shared/views/pressure';
import { EMPTY, LABEL, SENTENCE } from '../../../shared/words';
import { Person, Quiet } from '../../components/basics';
import { Table } from '../../components/Table';
import { TargetMark } from '../../components/Target';
import { row } from './cells';
import type { WaitingProps } from './NothingHit';
import { nothingHit, ProposalsWaiting, ZeroLine } from './NothingHit';

/** A line of text that acts, wrapping in its column where a button would widen the table. */
const textAction = xcss({
  backgroundColor: 'color.background.neutral.subtle',
  padding: 'space.0',
  textAlign: 'left',
});

interface CellProps {
  pressure: FollowUpPressure;
  /** Said once above the table instead, when every row is the same. */
  allProposed: boolean;
  onOpen: (id: string) => void;
}

/**
 * The follow-up, and the row's one action: its title opens why it ranks here, with Assign and
 * the work item in Jira on that page.
 */
const FollowUpCell = ({ pressure, allProposed, onOpen }: CellProps) => (
  <Stack space="space.050">
    <Pressable xcss={textAction} onClick={() => onOpen(pressure.followUp.id)}>
      <Text color="color.link">{`${pressure.followUp.key} ${pressure.followUp.title}`}</Text>
    </Pressable>
    {pressure.proposedOnly && !allProposed ? (
      <Inline>
        <Lozenge>{LABEL.notYetReviewed}</Lozenge>
      </Inline>
    ) : null}
    {pressure.declined ? (
      <Inline>
        <Lozenge>Closed without being done</Lozenge>
      </Inline>
    ) : null}
  </Stack>
);

/**
 * The incidents a follow-up answers, and on how many separate days its kind came back since it
 * opened, with every alert of the same title beside it and a doubt when it may be one alert
 * repeating. The incidents behind the count open from it.
 */

const IncidentsCell = ({
  pressure,
  onCameBack,
}: {
  pressure: FollowUpPressure;
  onCameBack?: (followUpId: string) => void;
}) => {
  const said = cameBackShort(pressure);
  return (
    <Stack space="space.025">
      <Text weight="semibold">{countCell(pressure.incidents)}</Text>
      {pressure.sameIncidentTitleAs ? (
        <Quiet>{sameTitleLine(pressure.sameIncidentTitleAs)}</Quiet>
      ) : null}
      {pressure.cameBack ? (
        <>
          <Inline>
            <Lozenge appearance="removed">{said.lozenge}</Lozenge>
          </Inline>
          <Quiet>{said.note}</Quiet>
          {onCameBack ? (
            // A pressable line wraps in its narrow column, where a button would widen the table.
            <Pressable xcss={textAction} onClick={() => onCameBack(pressure.followUp.id)}>
              <Text color="color.link">{CAME_BACK_ROWS.button(pressure.followUp.key)}</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </Stack>
  );
};

/** How long it has been open, how late, and, where only age put it above the next row, so. */
const OpenCell = ({
  pressure,
  aboveByAge,
}: {
  pressure: FollowUpPressure;
  aboveByAge?: string;
}) => (
  <Stack space="space.050">
    <Text>{age(pressure.ageDays)}</Text>
    <Inline>
      <TargetMark target={pressure.target} short rank={pressure.rank} />
    </Inline>
    {aboveByAge ? <Quiet>{aheadByAgeLine(aboveByAge)}</Quiet> : null}
  </Stack>
);

/** The count first, in bold, and who did it under it, so the numbers line up down the column. */
const HitCell = ({ pressure }: { pressure: FollowUpPressure }) => {
  if (pressure.runInto === 0) return null;
  const [count, ...by] = runIntoLine(pressure).split(', ');
  return (
    <Inline space="space.075" alignBlock="baseline" shouldWrap>
      <Text weight="semibold">{count}</Text>
      {by.length ? <Quiet>{by.join(', ')}</Quiet> : null}
    </Inline>
  );
};

/** A count, bold, or nothing at zero. */
const Count = ({ count }: { count: number }) => <Text weight="semibold">{countCell(count)}</Text>;

/** The owner, or an empty cell: no owner is not a fact worth a word on every row. */
const OwnerCell = ({ pressure }: { pressure: FollowUpPressure }) =>
  pressure.owner?.name || pressure.owner?.accountId ? <Person person={pressure.owner} /> : null;

/** Rank is narrow and the follow-up wide; the rest share what is left. */
const WIDTHS: Readonly<Record<string, number>> = { Rank: 5, 'Follow-up': 30 };

interface Props {
  rows: FollowUpPressure[];
  onOpen: (id: string) => void;
  /** Jira's own search, sorted by the two pressure fields. */
  backlogSearch?: string;
  /** Goes to pairing a code host, offered when nothing on the site's own records was hit. */
  onPair?: () => void;
  /** Opens the incidents behind a follow-up's came-back count. */
  onCameBack?: (followUpId: string) => void;
  /** Proposals of files waiting for the viewer, and the page that approves them. */
  proposals?: number;
  onProposals?: () => void;
  codeHost?: WaitingProps['codeHost'];
  /** Sore spots waiting for their owner's review, and the tab that lists them. */
  toReview?: number;
  onReview?: () => void;
}

/** What waits for review, counted, with one button to the list; nothing when none waits. */
const ToReview = ({
  count = 0,
  allProposed,
  onReview,
}: {
  count?: number;
  allProposed: boolean;
  onReview?: () => void;
}) => {
  if (count === 0) return allProposed ? <Text>{SENTENCE.noneReviewedYet}</Text> : null;
  return (
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Text>{allProposed ? SENTENCE.noneReviewedYet : TO_REVIEW.line(count)}</Text>
      {onReview ? (
        <Button spacing="compact" onClick={onReview}>
          {reviewNewSoreSpots(count)}
        </Button>
      ) : null}
    </Inline>
  );
};

/** The same ranking, outside Sore Spot: any backlog, filter or JQL can sort by it. */
const InJira = ({ href }: { href?: string }) =>
  href ? (
    <Text>
      <Link href={href} openNewTab>
        {SENTENCE.sortedInJira}
      </Link>
    </Text>
  ) : null;

export const HurtsMost = ({
  rows,
  onOpen,
  backlogSearch,
  onPair,
  onCameBack,
  proposals,
  onProposals,
  codeHost,
  toReview,
  onReview,
}: Props) => {
  const allProposed = rows.length > 1 && rows.every((pressure) => pressure.proposedOnly);
  const byAge = aheadByAgeOnly(rows);
  const columns = rankedColumns(rows);
  const cells = (p: FollowUpPressure): Record<string, ReactNode> => ({
    Rank: (
      <Text key="rank" weight="bold">
        {String(p.rank)}
      </Text>
    ),
    'Follow-up': (
      <FollowUpCell key="follow-up" pressure={p} allProposed={allProposed} onOpen={onOpen} />
    ),
    Open: <OpenCell key="open" pressure={p} aboveByAge={byAge.get(p.followUp.id)} />,
    Owner: <OwnerCell key="owner" pressure={p} />,
    Label: <Text key="label">{p.priorityName ?? ''}</Text>,
    Incidents: <IncidentsCell key="incidents" pressure={p} onCameBack={onCameBack} />,
    'Times hit (30 days)': <HitCell key="hits" pressure={p} />,
    'Work waiting': <Count key="waiting" count={p.workWaiting} />,
    'Plans changed': <Count key="plans" count={p.plansChanged} />,
  });
  const cellsOf = (p: FollowUpPressure): ReactNode[] => {
    const all = cells(p);
    return columns.map((column) => all[column]);
  };
  return (
    <Stack space="space.100">
      <ToReview count={toReview} allProposed={allProposed} onReview={onReview} />
      {allProposed && !nothingHit(rows) ? (
        <ProposalsWaiting count={proposals} onOpen={onProposals} />
      ) : null}
      <ZeroLine
        rows={rows}
        onPair={onPair}
        proposals={proposals}
        onProposals={onProposals}
        codeHost={codeHost}
      />
      <Table
        columns={columns}
        widths={columns.map((column) => WIDTHS[column])}
        rows={rows.map((pressure) => row(pressure.followUp.id, ...cellsOf(pressure)))}
        empty={EMPTY.hurtsMost}
      />
      {rows.length > 0 ? <InJira href={backlogSearch} /> : null}
    </Stack>
  );
};
