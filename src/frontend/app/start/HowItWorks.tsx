/**
 * The loop in three small cards, one line each. Each wears the colour its state wears on every
 * other screen: open is red, counted pressure is yellow, healed is green.
 */
import React from 'react';
import type { IconProps } from '@forge/react';
import { Box, Icon, Inline, Stack, Text } from '@forge/react';
import { HOW_IT_WORKS } from '../../../shared/words';
import { pillar } from '../../components/styles';

const LOOK: Record<(typeof HOW_IT_WORKS)[number]['step'], Pick<IconProps, 'glyph' | 'color'>> = {
  Warn: { glyph: 'warning', color: 'color.icon.danger' },
  Weigh: { glyph: 'graph-bar', color: 'color.icon.warning' },
  Heal: { glyph: 'check-circle', color: 'color.icon.success' },
};

export const HowItWorks = () => (
  <Inline space="space.150" shouldWrap rowSpace="space.150" alignBlock="stretch">
    {HOW_IT_WORKS.map((part, index) => (
      <Box key={part.step} xcss={pillar}>
        <Stack space="space.075">
          <Inline space="space.075" alignBlock="center">
            <Icon {...LOOK[part.step]} label="" size="small" />
            <Text weight="bold">{`${index + 1}. ${part.step}`}</Text>
          </Inline>
          <Text size="small" color="color.text.subtle">
            {part.line}
          </Text>
        </Stack>
      </Box>
    ))}
  </Inline>
);
