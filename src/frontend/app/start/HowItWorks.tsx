/** The loop in three steps, before anything is counted: what Sore Spot does, in one line each. */
import React from 'react';
import { Box, Heading, Inline, Stack, Text } from '@forge/react';
import { HOW_IT_WORKS } from '../../../shared/words';
import { compactTile } from '../../components/styles';

export const HowItWorks = () => (
  <Stack space="space.100">
    <Heading size="xsmall" as="h2">
      How it works
    </Heading>
    <Inline space="space.150" shouldWrap rowSpace="space.150" alignBlock="stretch">
      {HOW_IT_WORKS.map((part, index) => (
        <Box key={part.step} xcss={compactTile}>
          <Stack space="space.050">
            <Text weight="bold">{`${index + 1}. ${part.step}`}</Text>
            <Text>{part.line}</Text>
          </Stack>
        </Box>
      ))}
    </Inline>
  </Stack>
);
