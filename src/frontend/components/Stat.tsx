import React from 'react';
import type { ReactNode } from 'react';
import { Box, Heading, Inline, Pressable, Stack, Text } from '@forge/react';
import { compactTile, tile } from './styles';

interface Props {
  value: number | string;
  label: string;
  /** A second line, such as the age of the oldest. */
  note?: string;
  /** Every number opens the rows behind it, where there are rows to open. */
  onOpen?: () => void;
  /** A smaller tile, for a row of numbers that should not push the list below out of sight. */
  compact?: boolean;
}

const Body = ({ value, label, note, compact }: Props) => (
  <Stack space="space.050">
    <Heading size={compact ? 'medium' : 'large'} as="div">
      {String(value)}
    </Heading>
    <Text>{label}</Text>
    {note ? (
      <Text size="small" color="color.text.subtlest">
        {note}
      </Text>
    ) : null}
  </Stack>
);

/** One counted number, with the words that say what was counted. */
export const Stat = (props: Props) =>
  props.onOpen ? (
    <Pressable xcss={props.compact ? compactTile : tile} onClick={props.onOpen}>
      <Body {...props} />
    </Pressable>
  ) : (
    <Box xcss={props.compact ? compactTile : tile}>
      <Body {...props} />
    </Box>
  );

export const StatRow = ({ children }: { children: ReactNode }) => (
  <Inline space="space.150" shouldWrap rowSpace="space.150">
    {children}
  </Inline>
);
