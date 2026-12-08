/** Changes from the sample story, ready to check with one click. */
import React from 'react';
import { Box, Button, Heading, Inline, Stack, Text } from '@forge/react';
import type { CheckExample, DemoStatus } from '../../../shared/views/start';
import { Quiet, SampleTag } from '../../components/basics';
import { sunken } from '../../components/styles';

/** The examples the sample world left, or, on an older load, the one change it named. */
export function examplesIn(sample: DemoStatus | undefined): CheckExample[] {
  if (sample?.state !== 'ready' || !sample.records) return [];
  const { examples, change, path, repository } = sample.records;
  if (examples?.length) return examples;
  if (!change || !path) return [];
  return [
    {
      workItem: change,
      path,
      repository: repository ?? '',
      note: 'No incident ever happened in this file. See what an agent is told.',
    },
  ];
}

const labelOf = (example: CheckExample): string =>
  example.workItem
    ? `${example.workItem.key} changes ${example.path}`
    : `Rehearse a change to ${example.path}`;

interface Props {
  examples: CheckExample[];
  busy: boolean;
  onTry: (example: CheckExample) => void;
}

export const Examples = ({ examples, busy, onTry }: Props) =>
  examples.length === 0 ? null : (
    <Box xcss={sunken}>
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center">
          <Heading size="xsmall" as="h3">
            Try one from the sample world
          </Heading>
          <SampleTag world="sample" />
        </Inline>
        {examples.map((example) => (
          <Inline key={labelOf(example)} space="space.150" alignBlock="center" shouldWrap>
            <Button isDisabled={busy} onClick={() => onTry(example)}>
              {labelOf(example)}
            </Button>
            <Stack space="space.025">
              {example.workItem ? <Text>{example.workItem.title}</Text> : null}
              <Quiet>{example.note}</Quiet>
            </Stack>
          </Inline>
        ))}
      </Stack>
    </Box>
  );
