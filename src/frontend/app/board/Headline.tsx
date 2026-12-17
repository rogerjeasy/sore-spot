/**
 * The board's first line: the one follow-up to ship next, and why, in words a lead can read
 * aloud. Everything below it is the evidence.
 */
import React from 'react';
import { Box, Button, Heading, Inline, Stack, Text } from '@forge/react';
import { asksLine, compactLine, RANK_LINK, whyFirst } from '../../../shared/pressureWords';
import { historyNote } from '../../../shared/historyWords';
import type { BoardView } from '../../../shared/views/board';
import { TargetMark } from '../../components/Target';
import { Assign } from './Assign';
import { sunken } from '../../components/styles';

export const Headline = ({ board, onOpen }: { board: BoardView; onOpen: (id: string) => void }) => {
  const first = board.hurtsMost[0];
  if (!first) return null;
  // The reason line names a measure or two; the facts line under it leaves those out.
  const why = whyFirst(board.hurtsMost);
  const facts = compactLine(first, why.measures);
  return (
    <Box xcss={sunken}>
      <Inline space="space.200" alignBlock="center" spread="space-between" shouldWrap>
        <Stack space="space.075">
          <Text size="small" color="color.text.subtle">
            Ship this next
          </Text>
          <Heading size="medium" as="h3">{`${first.followUp.key} ${first.followUp.title}`}</Heading>
          <Text weight="medium">{why.line}</Text>
          {first.fromHistory ? (
            <Text size="small" color="color.text.subtle">
              {historyNote(first.fromHistory)}
            </Text>
          ) : null}
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <TargetMark target={first.target} />
            {facts ? <Text>{facts}</Text> : null}
          </Inline>
          {asksLine(first) ? (
            <Text size="small" color="color.text.subtle">
              {asksLine(first)}
            </Text>
          ) : null}
        </Stack>
        <Inline space="space.100" alignBlock="center">
          <Button appearance="primary" onClick={() => onOpen(first.followUp.id)}>
            {RANK_LINK.first}
          </Button>
          <Assign followUpId={first.followUp.id} />
        </Inline>
      </Inline>
    </Box>
  );
};
