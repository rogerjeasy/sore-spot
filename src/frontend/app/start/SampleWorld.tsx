import React from 'react';
import { Button, Inline, List, ListItem, LoadingButton, Stack, Text } from '@forge/react';
import type { WorkItemRef } from '../../../shared/views/card';
import type { DemoStatus } from '../../../shared/views/start';
import { Quiet, SampleTag, WorkItemLink } from '../../components/basics';
import { Section } from '../../components/Section';
import type { CheckPrefill } from '../../links';
import { DemoStatusLine, isBusy } from './DemoStatusLine';

interface Props {
  status: DemoStatus;
  busy: boolean;
  onLoad: () => void;
  onRemove: () => void;
  onCheck: (prefill: CheckPrefill) => void;
  onOpenBoard: () => void;
}

const ABOUT =
  'Fernhill Tickets is an invented company that sells tickets online. Its six incidents, their follow-ups and five weeks of work that ran into them are created as real Jira records in one sample project, labelled as sample data on every screen.';

/** A fourth thing to see, outside the three steps: the line that holds an agent back. */
const AgentAnswer = ({ item }: { item?: WorkItemRef }) =>
  item ? (
    <Inline space="space.050" alignBlock="center" shouldWrap>
      <Quiet>Also there: an agent answered for</Quiet>
      <WorkItemLink item={item} />
      <Quiet>and its answer waits for a person to confirm. Open the work item to see it.</Quiet>
    </Inline>
  ) : null;

const Steps = ({
  status,
  onCheck,
  onOpenBoard,
}: Pick<Props, 'status' | 'onCheck' | 'onOpenBoard'>) => {
  const records = status.records ?? {};
  const prefill = {
    workItem: records.change?.key,
    path: records.path,
    repository: records.repository,
  };
  return (
    <Stack space="space.150">
      <Text weight="semibold">Three steps, about a minute each</Text>
      <List type="ordered">
        <ListItem>
          <Text>
            Open the board. The first row is a follow-up that has been open for months, labelled
            Low, with work waiting for it.
          </Text>
        </ListItem>
        <ListItem>
          <Text>
            {`Check a change. ${records.change?.key ?? 'A work item'} is about to change a file where no incident ever happened. Answer “Waiting”.`}
          </Text>
        </ListItem>
        <ListItem>
          <Text>
            Back on the board, open the first follow-up and record a production deployment. Two sore
            spots heal, and the waiting work is told to go ahead.
          </Text>
        </ListItem>
      </List>
      <Inline space="space.100" shouldWrap>
        <Button appearance="primary" onClick={onOpenBoard}>
          Open the board
        </Button>
        <Button onClick={() => onCheck(prefill)}>Check a change</Button>
      </Inline>
      <AgentAnswer item={records.awaiting} />
    </Stack>
  );
};

/** Part two of "Start here": the whole loop on sample data, in about three minutes. */
export const SampleWorld = ({ status, busy, onLoad, onRemove, onCheck, onOpenBoard }: Props) => {
  const ready = status.state === 'ready';
  return (
    <Section
      title="2. See it work in three minutes"
      lead="One button loads a sample world. One removes it."
      aside={<SampleTag world="sample" />}
    >
      <Text>{ABOUT}</Text>
      <DemoStatusLine
        status={status}
        loading="Creating the sample project in Jira. This takes about a minute"
        removing="Removing the sample world"
      />
      {ready ? <Steps status={status} onCheck={onCheck} onOpenBoard={onOpenBoard} /> : null}
      <Inline space="space.100" alignBlock="center" shouldWrap>
        {ready ? null : (
          <LoadingButton
            appearance="primary"
            isLoading={busy}
            isDisabled={isBusy(status)}
            onClick={onLoad}
          >
            Load the sample world
          </LoadingButton>
        )}
        {ready || status.state === 'failed' ? (
          <LoadingButton appearance="subtle" isLoading={busy} onClick={onRemove}>
            Remove the sample world
          </LoadingButton>
        ) : null}
        {ready && status.projectKey ? (
          <Quiet>{`Jira project ${status.projectKey}. Removing moves it to Jira’s trash.`}</Quiet>
        ) : null}
      </Inline>
    </Section>
  );
};
