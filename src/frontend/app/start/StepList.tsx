/** A numbered path through the product, each step marked once the records say it happened. */
import React from 'react';
import type { ReactNode } from 'react';
import { Box, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { numberColumn } from '../../components/styles';

export interface Step {
  key: string;
  text: string;
  /** Undefined for a step that leaves no record, such as opening a page. */
  done?: boolean;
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
  /** Said once the last step that leaves a record is done. */
  closed?: { title: string; children: ReactNode };
}

/** The loop is closed by its last recorded step: healing, whether or not a card was answered. */
const isClosed = (steps: readonly Step[]): boolean =>
  steps.filter((step) => step.done !== undefined).at(-1)?.done === true;

export const StepList = ({ title, steps, closed }: Props) => (
  <Stack space="space.150">
    <Text weight="semibold">{title}</Text>
    <Stack space="space.100">
      {steps.map((step, index) => (
        <StepRow key={step.key} step={step} number={index + 1} />
      ))}
    </Stack>
    {closed && isClosed(steps) ? (
      <SectionMessage appearance="success" title={closed.title}>
        {closed.children}
      </SectionMessage>
    ) : null}
  </Stack>
);
