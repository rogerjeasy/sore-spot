import React from 'react';
import { Button, Inline, LoadingButton, Stack, Text } from '@forge/react';
import {
  SAMPLE_WORLD_ORDER,
  SAMPLE_WORLD_WORDS,
  wordsOfWorld,
} from '../../../shared/sampleWorldWords';
import { REMOVE, removeSampleWhat } from '../../../shared/startWords';
import type { WorkItemRef } from '../../../shared/views/card';
import type { DemoStatus, LoopProgress, SampleWorldId } from '../../../shared/views/start';
import { Quiet, SampleTag, WorkItemLink } from '../../components/basics';
import { ConfirmButton } from '../../components/ConfirmButton';
import { Section } from '../../components/Section';
import type { CheckPrefill } from '../../links';
import { DemoStatusLine, isBusy } from './DemoStatusLine';
import type { Step } from './StepList';
import { StepList } from './StepList';
import { TryRovo } from './TryRovo';

interface Props {
  status: DemoStatus;
  progress?: LoopProgress;
  busy: boolean;
  /** Only a Jira admin may load or remove it; the server asks again. */
  canManage: boolean;
  onLoad: (world: SampleWorldId) => void;
  onRemove: () => void;
  onCheck: (prefill: CheckPrefill) => void;
  onOpenBoard: () => void;
}

/** A fourth thing to see, outside the three steps: the line that holds an agent back. */
const AgentAnswer = ({ item }: { item?: WorkItemRef }) =>
  item ? (
    <Inline space="space.050" alignBlock="center" shouldWrap>
      <Text>Also there: an agent answered for</Text>
      <WorkItemLink item={item} />
      <Text>and its answer waits for a person to confirm. Open the work item to see it.</Text>
    </Inline>
  ) : null;

/** The three steps, in the loaded world's words, with the keys Jira gave its records. */
const stepsOf = (status: DemoStatus, progress?: LoopProgress): Step[] => {
  const words = wordsOfWorld(status.world);
  const records = status.records ?? {};
  return [
    { key: 'board', text: words.board },
    { key: 'check', text: words.check(records.change?.key), done: progress?.answered ?? false },
    { key: 'deploy', text: words.deploy(records.followUp?.key), done: progress?.healed ?? false },
  ];
};

const LOOP_CLOSED = {
  title: 'You walked the whole loop',
  children: (
    <Text>
      Warned, weighed, healed. The same rules now run on this site’s own incidents. To walk it
      again, remove the sample world and load it again.
    </Text>
  ),
};

type StepsProps = Pick<Props, 'status' | 'progress' | 'onCheck' | 'onOpenBoard'>;

const Steps = ({ status, progress, onCheck, onOpenBoard }: StepsProps) => {
  const records = status.records ?? {};
  const prefill = {
    workItem: records.change?.key,
    path: records.path,
    repository: records.repository,
  };
  return (
    <Stack space="space.150">
      <StepList
        title="Three steps, about a minute each"
        steps={stepsOf(status, progress)}
        closed={LOOP_CLOSED}
      />
      <Inline space="space.100" shouldWrap>
        <Button appearance="primary" onClick={onOpenBoard}>
          Open the board
        </Button>
        <Button onClick={() => onCheck(prefill)}>Check a change</Button>
      </Inline>
      <AgentAnswer item={records.awaiting} />
      <TryRovo records={records} />
    </Stack>
  );
};

type ActionProps = Pick<Props, 'status' | 'busy' | 'onLoad' | 'onRemove'>;

/**
 * The buttons. A load that failed kept what it made, so "Try again" picks up where it
 * stopped. A removal that failed is finished by removing again.
 */
const Actions = ({ status, busy, onLoad, onRemove }: ActionProps) => {
  const ready = status.state === 'ready';
  const failed = status.state === 'failed';
  const removalFailed = failed && status.failedWhile === 'removing';
  // A load that failed is tried again as the same world; otherwise each world is offered.
  const choices = failed ? [status.world ?? 'fernhill'] : SAMPLE_WORLD_ORDER;
  return (
    <Inline space="space.100" alignBlock="center" shouldWrap>
      {ready || removalFailed
        ? null
        : choices.map((world, index) => (
            <LoadingButton
              key={world}
              appearance={index === 0 ? 'primary' : 'default'}
              isLoading={busy}
              isDisabled={isBusy(status)}
              onClick={() => onLoad(world)}
            >
              {failed ? 'Try again' : SAMPLE_WORLD_WORDS[world].load}
            </LoadingButton>
          ))}
      {ready || failed ? (
        <ConfirmButton
          words={REMOVE.sample}
          what={removeSampleWhat(status.projectKey)}
          appearance={removalFailed ? 'primary' : 'subtle'}
          isLoading={busy}
          onConfirm={onRemove}
        />
      ) : null}
      {(ready || failed) && status.projectKey ? (
        <Quiet>{`Jira project ${status.projectKey}. Removing moves it to Jira’s trash.`}</Quiet>
      ) : null}
    </Inline>
  );
};

const ADMIN_ONLY = {
  load: 'A Jira admin can load the sample world.',
  remove: 'A Jira admin can remove the sample world.',
};

/** Part two of "Start here": the whole loop on sample data, in about three minutes. */
export const SampleWorld = (props: Props) => {
  const { status } = props;
  const ready = status.state === 'ready';
  // Before a world is chosen, both are described; after, the one that is here.
  const shown = status.state === 'absent' ? SAMPLE_WORLD_ORDER : [status.world ?? 'fernhill'];
  return (
    <Section
      title="2. See it work in three minutes"
      lead="One button loads a sample world. One removes it."
      aside={
        <SampleTag
          world="sample"
          label={shown.length === 1 ? wordsOfWorld(shown[0]).tag : undefined}
        />
      }
    >
      {shown.map((world) => (
        <Text key={world}>{SAMPLE_WORLD_WORDS[world].about}</Text>
      ))}
      <DemoStatusLine
        status={status}
        loading="Creating the sample project in Jira. This takes a minute or two"
        removing="Removing the sample world"
      />
      {ready ? <Steps {...props} /> : null}
      {props.canManage ? (
        <Actions {...props} />
      ) : (
        <Quiet>{ready ? ADMIN_ONLY.remove : ADMIN_ONLY.load}</Quiet>
      )}
    </Section>
  );
};
