/** The loop in three steps, before anything is counted: what Sore Spot does, in one line each. */
import React from 'react';
import { Box, Inline, Stack, Text } from '@forge/react';
import { HOW_IT_WORKS } from '../../../shared/words';
import { Section } from '../../components/Section';
import { textColumn } from '../../components/styles';

export const HowItWorks = () => (
  <Section title="How it works">
    <Inline space="space.300" shouldWrap rowSpace="space.200" alignBlock="start">
      {HOW_IT_WORKS.map((part, index) => (
        <Box key={part.step} xcss={textColumn}>
          <Stack space="space.050">
            <Text weight="bold">{`${index + 1}. ${part.step}`}</Text>
            <Text>{part.line}</Text>
          </Stack>
        </Box>
      ))}
    </Inline>
  </Section>
);
