/**
 * The ranked list of unfinished follow-ups. Its columns are the same on every board, a site's
 * own or a sample's; a count at zero leaves its cell empty.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Button, Inline, Link, Lozenge, Pressable, Stack, Text, xcss } from '@forge/react';
import { age } from '../../../shared/format';
import { CAME_BACK_ROWS, cameBackShort } from '../../../shared/cameBackWords';
import { RANK_LINK, runIntoLine } from '../../../shared/pressureWords';
import {
  aheadByAgeLine,
  aheadByAgeOnly,
  countCell,
  RANKED_COLUMNS,
  sameTitleLine,
} from '../../../shared/tableWords';
import type { FollowUpPressure } from '../../../shared/views/pressure';
import { PROPOSALS } from '../../../shared/proposalWords';
import { nothingHitNext } from '../../../shared/nothingHit';
import { EMPTY, LABEL, SENTENCE } from '../../../shared/words';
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
 * The incidents a follow-up answers, and on how many separate days its kind came back since it
 * opened, with every alert of the same title beside it and a doubt when it may be one alert
 * repeating. The incidents behind the count open from it.
 */
const textAction = xcss({
  backgroundColor: 'color.background.neutral.subtle',
  padding: 'space.0',
  textAlign: 'left',
});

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
      <TargetMark target={pressure.target} short />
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
const WIDTHS = [5, 30, undefined, undefined, undefined, undefined, undefined, undefined, undefined];

const nothingHit = (rows: readonly FollowUpPressure[]): boolean =>
  rows.every((pressure) => pressure.runInto === 0);

/** The one action when files wait for this person: nothing is hit until they are approved. */
const ProposalsWaiting = ({ count, onOpen }: { count?: number; onOpen?: () => void }) =>
  count && onOpen ? (
    <Inline>
      <Button appearance="primary" onClick={onOpen}>
        {PROPOSALS.action(count)}
      </Button>
    </Inline>
  ) : null;

interface WaitingProps {
  onPair?: () => void;
  proposals?: number;
  onProposals?: () => void;
  /** Whether a code host is paired and backfill ran, as Start here reads them. */
  codeHost?: { paired: boolean; backfillRan: boolean };
}

/**
 * On a site's own records, nothing hit yet: the next step, read from the same records as Start
 * here, so a step it marks done is never asked for again.
 */
const NothingHitOnSite = ({ onPair, proposals, onProposals, codeHost }: WaitingProps) => {
  const next = nothingHitNext({ ...codeHost, proposals });
  const onClick =
    next.action === 'pair' ? onPair : next.action === 'proposals' ? onProposals : undefined;
  return (
    <Stack space="space.075">
      <Text>{next.line}</Text>
      {next.button && onClick ? (
        <Inline>
          <Button appearance="primary" onClick={onClick}>
            {next.button}
          </Button>
        </Inline>
      ) : null}
    </Stack>
  );
};

interface ZeroLineProps extends WaitingProps {
  rows: FollowUpPressure[];
}

/** Times hit is zero everywhere: nothing has been checked yet, which is worth saying. */
const ZeroLine = ({ rows, ...waiting }: ZeroLineProps) => {
  if (rows.length === 0 || !nothingHit(rows)) return null;
  return rows[0]?.world === 'real' ? (
    <NothingHitOnSite {...waiting} />
  ) : (
    <Text>{SENTENCE.nobodyRanIntoYet}</Text>
  );
};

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

export const HurtsMost = ({
  rows,
  onOpen,
  backlogSearch,
  onPair,
  onCameBack,
  proposals,
  onProposals,
  codeHost,
}: Props) => {
  const allProposed = rows.length > 1 && rows.every((pressure) => pressure.proposedOnly);
  const byAge = aheadByAgeOnly(rows);
  const cells = (p: FollowUpPressure): ReactNode[] => [
    <Text key="rank" weight="bold">
      {String(p.rank)}
    </Text>,
    <FollowUpCell key="follow-up" pressure={p} allProposed={allProposed} onOpen={onOpen} />,
    <OpenCell key="open" pressure={p} aboveByAge={byAge.get(p.followUp.id)} />,
    <OwnerCell key="owner" pressure={p} />,
    <Text key="label">{p.priorityName ?? ''}</Text>,
    <IncidentsCell key="incidents" pressure={p} onCameBack={onCameBack} />,
    <HitCell key="hits" pressure={p} />,
    <Count key="waiting" count={p.workWaiting} />,
    <Count key="plans" count={p.plansChanged} />,
  ];
  return (
    <Stack space="space.100">
      {allProposed ? <Text>{SENTENCE.noneReviewedYet}</Text> : null}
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
        columns={[...RANKED_COLUMNS]}
        widths={WIDTHS}
        rows={rows.map((pressure) => row(pressure.followUp.id, ...cells(pressure)))}
        empty={EMPTY.hurtsMost}
      />
      {rows.length > 0 ? <InJira href={backlogSearch} /> : null}
    </Stack>
  );
};
