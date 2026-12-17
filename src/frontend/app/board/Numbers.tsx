/** The board's top: which records it shows, and its three numbers in one compact row. */
import React from 'react';
import { Button, ButtonGroup, Inline, Stack, Text } from '@forge/react';
import type { World } from '../../../shared/domain';
import { age } from '../../../shared/format';
import type { BoardNumberName } from '../../../shared/pressureWords';
import {
  BOARD_NUMBER,
  oneNumberLine,
  SHOW_ROWS,
  zeroNumbersLine,
} from '../../../shared/pressureWords';
import { wordsOfWorld } from '../../../shared/sampleWorldWords';
import type { BoardView } from '../../../shared/views/board';
import { Quiet, SampleTag } from '../../components/basics';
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
    <ButtonGroup label="Which records this page shows">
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

interface Tile {
  name: BoardNumberName;
  value: number;
  note?: string;
  onOpen: () => void;
}

/** One number alone, as a sentence; a number whose rows are elsewhere keeps its way there. */
const OneNumber = ({ tile, oldestDays }: { tile: Tile; oldestDays?: number }) => (
  <Inline space="space.100" alignBlock="baseline" shouldWrap>
    <Text weight="medium">{oneNumberLine(tile.name, tile.value, oldestDays)}</Text>
    {tile.name === 'unfinished' ? null : (
      <Button appearance="subtle" spacing="compact" onClick={tile.onOpen}>
        {SHOW_ROWS}
      </Button>
    )}
  </Inline>
);

/**
 * A number at zero is not drawn as a tile, the same rule the ranked table follows: the zeros
 * are said once, in a sentence, under the tiles that remain. One number alone is a sentence too.
 */
export const Numbers = ({ board, onAsk, onTab }: Props) => {
  const { numbers, world } = board;
  const oldest =
    numbers.oldestDays === undefined ? undefined : `The oldest: ${age(numbers.oldestDays)}.`;
  const tiles: Tile[] = [
    {
      name: 'unfinished',
      value: numbers.unfinishedFollowUps,
      note: oldest,
      onOpen: () => onTab(TAB.hurtsMost),
    },
    { name: 'waiting', value: numbers.workWaiting, onOpen: () => onTab(TAB.waiting) },
    {
      name: 'plansChanged',
      value: numbers.plansChanged,
      onOpen: () => onAsk({ kind: 'plans_changed', world }),
    },
  ];
  const shown = tiles.filter((tile) => tile.value > 0);
  const zeros = zeroNumbersLine(tiles.filter((tile) => tile.value === 0).map((tile) => tile.name));
  return (
    <Stack space="space.100">
      {shown.length === 1 && shown[0] ? (
        <OneNumber tile={shown[0]} oldestDays={numbers.oldestDays} />
      ) : null}
      {shown.length > 1 ? (
        <StatRow>
          {shown.map((tile) => (
            <Stat
              key={tile.name}
              compact
              value={tile.value}
              label={BOARD_NUMBER[tile.name](tile.value)}
              note={tile.note}
              onOpen={tile.onOpen}
            />
          ))}
        </StatRow>
      ) : null}
      {zeros ? <Quiet>{zeros}</Quiet> : null}
    </Stack>
  );
};
