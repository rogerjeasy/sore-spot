/**
 * The board's second tab: the evidence behind the ranking, for whoever wants to dig. Nothing
 * here is needed to decide what to ship next, so none of it is on the first screen.
 */
import React from 'react';
import type { ReactNode } from 'react';
import { Heading, Stack, Text } from '@forge/react';
import { age } from '../../../shared/format';
import type { BoardView } from '../../../shared/views/board';
import type { FollowUpPressure } from '../../../shared/views/pressure';
import { SENTENCE } from '../../../shared/words';
import { Person, Quiet, WorkItemLink } from '../../components/basics';
import { Recurring } from '../../components/Recurring';
import { Table } from '../../components/Table';
import { Attention } from './Attention';
import { row } from './cells';
import { Debt } from './Debt';
import { RepeatsList } from './RepeatsList';
import { Stopgaps } from './Stopgaps';

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <Stack space="space.100">
    <Heading size="xsmall" as="h2">
      {title}
    </Heading>
    {children}
  </Stack>
);

/** Incidents and alerts linked as work: shown, so nothing is hidden, but never ranked. */
const Linked = ({ items }: { items: FollowUpPressure[] }) => (
  <Part title={`Linked, not a follow-up (${items.length})`}>
    <Quiet>{SENTENCE.linkedNotFollowUp}</Quiet>
    <Table
      columns={['Linked work', 'Open', 'Owner']}
      rows={items.map((item) =>
        row(
          item.followUp.id,
          <WorkItemLink item={item.followUp} withTitle />,
          <Text>{age(item.ageDays)}</Text>,
          <Person person={item.owner} />,
        ),
      )}
      empty=""
    />
  </Part>
);

interface Props {
  board: BoardView;
  onOpenReview: (soreSpotId: string) => void;
  onOpenFollowUp: (followUpId: string) => void;
  onChanged: () => void;
}

export const More = ({ board, onOpenReview, onOpenFollowUp, onChanged }: Props) => (
  <Stack space="space.400">
    {board.recurrence ? (
      <Part title="Incidents that keep coming back">
        <Recurring view={board.recurrence} onOpenFollowUp={onOpenFollowUp} />
      </Part>
    ) : null}
    {board.debt.length >= 4 ? (
      <Part title="Sore spots not yet healed, and fixes that held">
        <Debt
          points={board.debt}
          held={board.held}
          install={{
            installedAt: board.sinceInstall?.since,
            closedBeforeInstall: board.history.filter((item) => item.ended === 'beforeInstall')
              .length,
          }}
        />
      </Part>
    ) : null}
    <Stopgaps notes={board.stopgaps} onChanged={onChanged} />
    <Part title={`Repeats (${board.repeats.length})`}>
      <Quiet>{SENTENCE.repeatsRule}</Quiet>
      <RepeatsList items={board.repeats} onOpen={onOpenReview} />
    </Part>
    <Part title="Needs a look">
      <Attention view={board.attention} onOpen={onOpenReview} />
    </Part>
    {board.linked.length ? <Linked items={board.linked} /> : null}
  </Stack>
);
