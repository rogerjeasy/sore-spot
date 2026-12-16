/**
 * Folded at the foot of "Start here": the same answers, asked of the Sore Spot agent in Rovo
 * where the site has it, and of a coding agent through the MCP server where it does not.
 */
import React from 'react';
import { CodeBlock, Stack, Text } from '@forge/react';
import { ROVO } from '../../../shared/startWords';
import type { DemoStatus } from '../../../shared/views/start';
import { Quiet, WorkItemLink } from '../../components/basics';
import { Fold } from '../../components/Fold';

type Records = NonNullable<DemoStatus['records']>;

/** The prompts, with the keys Jira gave the sample records on this site. */
export function rovoPrompts(records: Records): string[] {
  const prompts = ['Which follow-ups are under the most pressure?'];
  if (records.change?.key && records.path) {
    prompts.push(
      `I'm working on ${records.change.key} and I'm about to change ${records.path}. What should I know before I edit it?`,
    );
  }
  return prompts;
}

const Prompt = ({ text }: { text: string }) => (
  <CodeBlock text={text} language="text" showLineNumbers={false} shouldWrapLongLines />
);

export const TryRovo = ({ records }: { records: Records }) => (
  <Fold title={ROVO.title} summary="Ask Rovo, or connect a coding agent through MCP.">
    <Stack space="space.150">
      <Text>{ROVO.howTo}</Text>
      {rovoPrompts(records).map((text) => (
        <Prompt key={text} text={text} />
      ))}
      <Quiet>{ROVO.cost}</Quiet>
      {records.awaiting ? (
        <Text>
          An agent already answered for <WorkItemLink item={records.awaiting} />; its answer waits
          for a person to confirm.
        </Text>
      ) : null}
      <Text weight="semibold">A coding agent, with or without Rovo</Text>
      <Text>{ROVO.without}</Text>
      <Prompt text={ROVO.mcpCommand} />
      <Quiet>{ROVO.afterCommand}</Quiet>
    </Stack>
  </Fold>
);
