import React from 'react';
import { Box, Inline, Lozenge, Stack, Text } from '@forge/react';
import { compactLine } from '../../shared/pressureWords';
import type { FollowUpPressure } from '../../shared/views/pressure';
import { LABEL } from '../../shared/words';
import { Quiet, WorkItemLink } from '../components/basics';
import { numberColumn } from '../components/styles';
import { TargetMark } from '../components/Target';

/**
 * One follow-up on a narrow dashboard: its rank, its link, its counts in one line, and one line
 * of why it ranks there. The counts already say its label, so the label is not said twice.
 */
export const PressureRow = ({
  pressure,
  reason,
}: {
  pressure: FollowUpPressure;
  reason?: string;
}) => (
  <Inline space="space.100" alignBlock="start">
    <Box xcss={numberColumn}>
      <Text weight="bold">{String(pressure.rank)}</Text>
    </Box>
    <Stack space="space.025">
      <WorkItemLink item={pressure.followUp} withTitle />
      <Inline space="space.075" alignBlock="center" shouldWrap>
        {pressure.proposedOnly ? <Lozenge>{LABEL.notYetReviewed}</Lozenge> : null}
        {pressure.declined ? null : <TargetMark target={pressure.target} rank={pressure.rank} />}
        <Quiet>{compactLine(pressure)}</Quiet>
      </Inline>
      {reason ? <Text size="small">{reason}</Text> : null}
    </Stack>
  </Inline>
);
