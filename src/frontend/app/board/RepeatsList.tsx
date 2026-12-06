/**
 * Repeats (description, section 10.12): a later incident on code an earlier sore spot had
 * already marked, and how the changes that met the earlier one were answered.
 */
import React from 'react';
import { Inline, Lozenge, Stack, Text } from '@forge/react';
import { ANSWER_KINDS } from '../../../shared/domain';
import { days, formatDate, plural } from '../../../shared/format';
import type { RepeatItem } from '../../../shared/views/board';
import { ANSWER_WORD, EMPTY } from '../../../shared/words';
import { Quiet } from '../../components/basics';
import { Mark } from '../../components/Mark';
import { Table } from '../../components/Table';
import { IncidentCell, NOT_SHOWN, OpenCell, row } from './cells';

const answeredLines = (item: RepeatItem): string[] => {
  const given = ANSWER_KINDS.filter((kind) => item.earlierAnswers[kind] > 0).map(
    (kind) => `${ANSWER_WORD[kind]}: ${item.earlierAnswers[kind]}`,
  );
  const answered = ANSWER_KINDS.reduce((sum, kind) => sum + item.earlierAnswers[kind], 0);
  const silent = Math.max(0, item.earlierTouches - answered);
  return [...given, ...(silent > 0 ? [`No answer: ${silent}`] : [])];
};

const EarlierCell = ({ item }: { item: RepeatItem }) => (
  <Stack space="space.025">
    <Inline space="space.050" shouldWrap>
      <Mark state={item.earlier.state} />
      {item.reinjured ? (
        <Lozenge appearance="removed" isBold>
          Did not hold
        </Lozenge>
      ) : null}
    </Inline>
    <IncidentCell item={item.earlier} />
    {item.reinjured ? (
      <Quiet>{`Healed on ${formatDate(item.reinjured.healedAt)}, hurt again ${days(item.reinjured.daysAfterHealing)} later.`}</Quiet>
    ) : null}
  </Stack>
);

const PlacesCell = ({ item }: { item: RepeatItem }) =>
  item.paths.length ? (
    <Stack space="space.025">
      {item.paths.map((path) => (
        <Text key={path}>{path}</Text>
      ))}
    </Stack>
  ) : (
    <Text>{NOT_SHOWN}</Text>
  );

const AnsweredCell = ({ item }: { item: RepeatItem }) =>
  item.earlierTouches === 0 ? (
    <Quiet>No change met it before this incident.</Quiet>
  ) : (
    <Stack space="space.025">
      <Text>{plural(item.earlierTouches, 'change')}</Text>
      {answeredLines(item).map((line) => (
        <Quiet key={line}>{line}</Quiet>
      ))}
    </Stack>
  );

interface Props {
  items: RepeatItem[];
  onOpen: (soreSpotId: string) => void;
}

export const RepeatsList = ({ items, onOpen }: Props) => (
  <Table
    columns={[
      'Later incident',
      'Earlier sore spot',
      'Shared places',
      'How the earlier touches were answered',
      '',
    ]}
    rows={items.map((item) =>
      row(
        `${item.later.soreSpotId}|${item.earlier.soreSpotId}`,
        <IncidentCell item={item.later} />,
        <EarlierCell item={item} />,
        <PlacesCell item={item} />,
        <AnsweredCell item={item} />,
        <OpenCell item={item.later} action="Open" onOpen={onOpen} />,
      ),
    )}
    empty={EMPTY.repeats}
  />
);
