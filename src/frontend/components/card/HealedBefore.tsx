/** A card's line for code that healed once before and was hurt again. */
import React from 'react';
import { Lozenge, Stack, Text } from '@forge/react';
import { healedBeforeLine } from '../../../shared/healingWords';
import type { HealedBefore } from '../../../shared/views/card';
import { Row } from '../basics';

export const HealedBeforeRow = ({ before }: { before: HealedBefore }) => (
  <Row label="Healed before">
    <Stack space="space.050">
      <Lozenge appearance="removed" isBold>
        The last cure did not hold
      </Lozenge>
      <Text>{healedBeforeLine(before)}</Text>
    </Stack>
  </Row>
);
