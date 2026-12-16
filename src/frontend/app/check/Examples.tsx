/** Changes from the sample story, ready to check with one click. */
import React from 'react';
import { Box, Button, Heading, Inline, Stack, Text } from '@forge/react';
import type { CheckExample, DemoStatus } from '../../../shared/views/start';
import { Quiet, SampleTag } from '../../components/basics';
import { actionColumn, grow, sunken } from '../../components/styles';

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

/** The button says what it does to which work item; a rehearsal names no work item. */
const buttonOf = (example: CheckExample): string =>
  example.workItem ? `Check ${example.workItem.key}` : 'Try it';

/** The file is what tells two examples of one change apart, so it leads. */
const fileOf = (path: string): string => path.split('/').pop() ?? path;

interface Props {
  examples: CheckExample[];
  busy: boolean;
  onTry: (example: CheckExample) => void;
}

/** One row of the grid: the button in a column of its own, the words on its baseline. */
const ExampleRow = ({
  example,
  busy,
  onTry,
}: { example: CheckExample } & Omit<Props, 'examples'>) => (
  <Inline space="space.200" alignBlock="baseline">
    <Box xcss={actionColumn}>
      <Button isDisabled={busy} onClick={() => onTry(example)}>
        {buttonOf(example)}
      </Button>
    </Box>
    <Box xcss={grow}>
      <Stack space="space.025">
        <Inline space="space.075" alignBlock="baseline" shouldWrap>
          <Text weight="semibold">{fileOf(example.path)}</Text>
          <Quiet>
            {example.workItem ? example.workItem.title : 'no work item: nothing is counted'}
          </Quiet>
        </Inline>
        <Text size="small" color="color.text.subtle">
          {example.note}
        </Text>
      </Stack>
    </Box>
  </Inline>
);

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
          <ExampleRow
            key={`${example.workItem?.key ?? ''}|${example.path}`}
            example={example}
            busy={busy}
            onTry={onTry}
          />
        ))}
      </Stack>
    </Box>
  );
