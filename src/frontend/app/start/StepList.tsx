/** A numbered path through the product, each step marked once the records say it happened. */
import React from 'react';
import type { ReactNode } from 'react';
import { Box, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import type { StepMark } from '../../../shared/loop';
import { loopLeftLine, loopState } from '../../../shared/loop';
import { numberColumn } from '../../components/styles';

export interface Step extends StepMark {
  text: string;
}

const StepRow = ({ step, number }: { step: Step; number: number }) => (
  <Inline space="space.100" alignBlock="start">
    <Box xcss={numberColumn}>
      <Text weight="semibold">{`${number}.`}</Text>
    </Box>
    <Stack space="space.050">
      <Text>{step.text}</Text>
      {step.done ? (
        <Inline>
          <Lozenge appearance="success">✓ Done</Lozenge>
        </Inline>
      ) : null}
    </Stack>
  </Inline>
);

interface Props {
  title: string;
  steps: Step[];
  /** Said once every step that leaves a record is done. */
  closed?: { title: string; children: ReactNode };
  /** How to walk the loop again from the start, said when a step was skipped. */
  startAgain?: string;
}

const START_AGAIN = 'To see it whole, walk the steps again in order.';

export const StepList = ({ title, steps, closed, startAgain = START_AGAIN }: Props) => {
  const state = loopState(steps);
  const left = loopLeftLine(state, startAgain);
  return (
    <Stack space="space.150">
      <Text weight="semibold">{title}</Text>
      <Stack space="space.100">
        {steps.map((step, index) => (
          <StepRow key={step.key} step={step} number={index + 1} />
        ))}
      </Stack>
      {closed && state.kind === 'closed' ? (
        <SectionMessage appearance="success" title={closed.title}>
          {closed.children}
        </SectionMessage>
      ) : null}
      {left ? <Text>{left}</Text> : null}
    </Stack>
  );
};
