/** The board's top: which records it shows, and its three numbers in one compact row. */
import React from 'react';
import { Button, ButtonGroup } from '@forge/react';
import type { World } from '../../../shared/domain';
import { age, wordFor } from '../../../shared/format';
import { wordsOfWorld } from '../../../shared/sampleWorldWords';
import type { BoardView } from '../../../shared/views/board';
import { SampleTag } from '../../components/basics';
import { Stat, StatRow } from '../../components/Stat';
import type { NumberQuestion } from './NumberRowsDialog';

const worldName = (world: World, board: BoardView): string =>
  world === 'real' ? 'This site' : wordsOfWorld(board.sampleWorld).switchName;

/** Real and sample records never mix in a count, so the board shows one world at a time. */
export const WorldSwitch = ({
  board,
  onChoose,
}: {
  board: BoardView;
  onChoose: (world: World) => void;
}) => {
  const present = board.worlds.filter(
    (summary) => summary.soreSpots > 0 || summary.world === board.world,
  );
  if (present.length < 2)
    return <SampleTag world={board.world} label={wordsOfWorld(board.sampleWorld).tag} />;
  return (
    <ButtonGroup label="Which records the board shows">
      {present.map((summary) => (
        <Button
          key={summary.world}
          isSelected={summary.world === board.world}
          onClick={() => onChoose(summary.world)}
        >
          {worldName(summary.world, board)}
        </Button>
      ))}
    </ButtonGroup>
  );
};

/** The tabs a number on top opens: its own rows. */
export const TAB = { hurtsMost: 0, waiting: 1, more: 4 } as const;

interface Props {
  board: BoardView;
  onAsk: (question: NumberQuestion) => void;
  onTab: (tab: number) => void;
}

export const Numbers = ({ board, onAsk, onTab }: Props) => {
  const { numbers, world } = board;
  const oldest =
    numbers.oldestDays === undefined ? undefined : `The oldest: ${age(numbers.oldestDays)}.`;
  return (
    <StatRow>
      <Stat
        compact
        value={numbers.unfinishedFollowUps}
        label={`unfinished ${wordFor(numbers.unfinishedFollowUps, 'follow-up')}`}
        note={oldest}
        onOpen={() => onTab(TAB.hurtsMost)}
      />
      <Stat
        compact
        value={numbers.workWaiting}
        label={`${wordFor(numbers.workWaiting, 'piece')} of work waiting for one`}
        onOpen={() => onTab(TAB.waiting)}
      />
      <Stat
        compact
        value={numbers.plansChanged}
        label={`${wordFor(numbers.plansChanged, 'plan')} changed in 30 days`}
        note="Work that changed its plan after a warning."
        onOpen={() => onAsk({ kind: 'plans_changed', world })}
      />
    </StatRow>
  );
};
