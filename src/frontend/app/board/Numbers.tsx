/** The board's top: which records it shows, and its three numbers in one compact row. */
import React from 'react';
import { Button, ButtonGroup, Inline, Stack, Text } from '@forge/react';
import type { World } from '../../../shared/domain';
import { age, plural } from '../../../shared/format';
import type { BoardNumberName } from '../../../shared/pressureWords';
import {
  BOARD_NUMBER,
  oneNumberLine,
  SHOW_ROWS,
  zeroNumbersLine,
} from '../../../shared/pressureWords';
import type { SinceInstall } from '../../../core/sinceInstall';
import { wordsOfWorld } from '../../../shared/sampleWorldWords';
import { sinceInstallLines } from '../../../shared/sinceInstallWords';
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
const OneNumber = ({
  tile,
  oldestDays,
  incidents,
}: {
  tile: Tile;
  oldestDays?: number;
  incidents?: number;
}) => (
  <Inline space="space.100" alignBlock="baseline" shouldWrap>
    <Text weight="medium">{oneNumberLine(tile.name, tile.value, oldestDays, incidents)}</Text>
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
  const from =
    numbers.incidents !== undefined && numbers.incidents !== numbers.unfinishedFollowUps
      ? `From ${plural(numbers.incidents, 'incident')}.`
      : '';
  const oldest =
    [from, numbers.oldestDays === undefined ? '' : `The oldest: ${age(numbers.oldestDays)}.`]
      .filter(Boolean)
      .join(' ') || undefined;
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
        <OneNumber tile={shown[0]} oldestDays={numbers.oldestDays} incidents={numbers.incidents} />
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
      {board.sinceInstall ? <SinceInstallTiles view={board.sinceInstall} /> : null}
    </Stack>
  );
};

/**
 * What changed since Sore Spot was installed, for whoever asks whether it earns its keep:
 * counts from its own records, a zero left out, and one plain line when nothing shipped.
 */
const SinceInstallTiles = ({ view }: { view: SinceInstall }) => {
  const words = sinceInstallLines(view);
  return (
    <Stack space="space.075">
      <Text size="small" weight="semibold" color="color.text.subtle">
        {words.title}
      </Text>
      {words.tiles.length ? (
        <StatRow>
          {words.tiles.map((tile) => (
            <Stat key={tile.label} compact value={tile.value} label={tile.label} />
          ))}
        </StatRow>
      ) : null}
      {words.none ? <Quiet>{words.none}</Quiet> : null}
    </Stack>
  );
};
