/**
 * "Try it": one sample world, a two-line description, and three steps that tick themselves
 * as the records say they happened. One primary button: the next step.
 */
import React from 'react';
import { Box, Button, Heading, Inline, LoadingButton, Lozenge, Stack, Text } from '@forge/react';
import type { WalkStep } from '../../../shared/sampleWorldWords';
import { SAMPLE_WORLD_WORDS, wordsOfWorld } from '../../../shared/sampleWorldWords';
import { loopLeftLine, loopState } from '../../../shared/loop';
import { REMOVE, removeSampleWhat, START_AGAIN } from '../../../shared/startWords';
import type { DemoStatus, LoopProgress, SampleWorldId } from '../../../shared/views/start';
import { Quiet, SampleTag } from '../../components/basics';
import { ConfirmButton } from '../../components/ConfirmButton';
import { Disclosure } from '../../components/Disclosure';
import { Fold } from '../../components/Fold';
import { firstListRow, grow, listRow, stepMark, surface } from '../../components/styles';
import type { CheckPrefill } from '../../links';
import { DemoStatusLine, isBusy } from './DemoStatusLine';

export interface SampleProps {
  status: DemoStatus;
  progress?: LoopProgress;
  busy: boolean;
  /** Only a Jira admin may load or remove it; the server asks again. */
  canManage: boolean;
  onLoad: (world: SampleWorldId) => void;
  onRemove: () => void;
  onCheck: (prefill: CheckPrefill) => void;
  onOpenBoard: () => void;
  onOpenFollowUp: (followUpId: string) => void;
  /**
   * This site's own records found unfinished follow-ups: they come first, and the sample is
   * folded under them with no primary button of its own, so the page has one.
   */
  second?: boolean;
}

/** The world this section is about: the one loaded, or the real record when none is. */
export const shownWorld = (status: DemoStatus): SampleWorldId =>
  status.state === 'absent' ? 'wikimedia' : (status.world ?? 'fernhill');

interface Row extends WalkStep {
  done: boolean;
  next: boolean;
  onGo: () => void;
}

const StepRow = ({ row, number, second }: { row: Row; number: number; second?: boolean }) => (
  <Box xcss={number === 1 ? firstListRow : listRow}>
    <Inline space="space.150" alignBlock="center" spread="space-between">
      <Box xcss={stepMark}>
        {row.done ? (
          <Lozenge appearance="success">✓ Done</Lozenge>
        ) : (
          <Lozenge appearance={row.next ? 'inprogress' : 'default'}>{`Step ${number}`}</Lozenge>
        )}
      </Box>
      <Box xcss={grow}>
        <Stack space="space.025">
          <Text weight="semibold">{row.title}</Text>
          <Text size="small" color="color.text.subtle">
            {row.line}
          </Text>
        </Stack>
      </Box>
      <Button appearance={row.next && !second ? 'primary' : 'default'} onClick={row.onGo}>
        {row.button}
      </Button>
    </Inline>
  </Box>
);

type WalkProps = Pick<
  SampleProps,
  'status' | 'progress' | 'onCheck' | 'onOpenBoard' | 'onOpenFollowUp' | 'second'
>;

const Walk = ({ status, progress, onCheck, onOpenBoard, onOpenFollowUp, second }: WalkProps) => {
  const records = status.records ?? {};
  const words = wordsOfWorld(status.world);
  const answered = progress?.answered ?? false;
  const healed = progress?.healed ?? false;
  const steps = words.walk({
    change: records.change?.key,
    followUp: records.followUp?.key,
    shipped: healed,
  });
  // Opening the board leaves no record: it counts as seen once a later step is done.
  const done = [answered || healed, answered, healed];
  const nextIndex = done.indexOf(false);
  const go = [
    onOpenBoard,
    () =>
      onCheck({
        workItem: records.change?.key,
        path: records.path,
        repository: records.repository,
      }),
    () => (records.followUp ? onOpenFollowUp(records.followUp.id) : onOpenBoard()),
  ];
  const rows: Row[] = steps.map((step, index) => ({
    ...step,
    done: done[index] ?? false,
    next: index === nextIndex,
    onGo: go[index] ?? onOpenBoard,
  }));
  const state = loopState([
    { key: 'board' },
    { key: 'check', done: answered },
    { key: 'deploy', done: healed },
  ]);
  const left = loopLeftLine(state, START_AGAIN.sample);
  return (
    <Stack space="space.100">
      <Stack space="space.0">
        {rows.map((row, index) => (
          <StepRow key={row.title} row={row} number={index + 1} second={second} />
        ))}
      </Stack>
      {state.kind === 'closed' ? (
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance="success" isBold>
            Loop closed
          </Lozenge>
          <Text>Warned, weighed, healed. The same rules run on this site’s own incidents.</Text>
        </Inline>
      ) : null}
      {left && state.kind === 'skipped' ? <Quiet>{left}</Quiet> : null}
    </Stack>
  );
};

type ActionProps = Pick<SampleProps, 'status' | 'busy' | 'onLoad' | 'onRemove' | 'second'>;

/** Load, or try again. A load that failed kept what it made, so it picks up where it stopped. */
const Load = ({ status, busy, onLoad, second }: ActionProps) => {
  const world = shownWorld(status);
  const failed = status.state === 'failed';
  if (status.state === 'ready' || (failed && status.failedWhile === 'removing')) return null;
  return (
    <Inline>
      <LoadingButton
        appearance={second ? 'default' : 'primary'}
        isLoading={busy}
        isDisabled={isBusy(status)}
        onClick={() => onLoad(world)}
      >
        {failed ? 'Try again' : SAMPLE_WORLD_WORDS[world].load}
      </LoadingButton>
    </Inline>
  );
};

const Remove = ({ status, busy, onRemove }: ActionProps) =>
  status.state === 'ready' || status.state === 'failed' ? (
    <Inline space="space.150" alignBlock="center" shouldWrap>
      <ConfirmButton
        words={REMOVE.sample}
        what={removeSampleWhat(status.projectKey)}
        appearance={status.failedWhile === 'removing' ? 'primary' : 'subtle'}
        isLoading={busy}
        onConfirm={onRemove}
      />
      {status.projectKey ? (
        <Quiet>{`Jira project ${status.projectKey}. It moves to Jira’s trash.`}</Quiet>
      ) : null}
    </Inline>
  ) : null;

const ADMIN_ONLY = {
  load: 'A Jira admin can load the sample world.',
  remove: 'A Jira admin can remove the sample world.',
};

/** The walk, its status, and loading and removing it: the same folded or not. */
const Body = (props: SampleProps) => {
  const { status } = props;
  const words = SAMPLE_WORLD_WORDS[shownWorld(status)];
  const ready = status.state === 'ready';
  return (
    <Stack space="space.200">
      <DemoStatusLine
        status={status}
        loading="Creating the sample project in Jira. This takes a minute or two"
        removing="Removing the sample world"
      />
      {ready ? <Walk {...props} /> : null}
      {props.canManage ? (
        <Load {...props} />
      ) : (
        <Quiet>{ready ? ADMIN_ONLY.remove : ADMIN_ONLY.load}</Quiet>
      )}
      <Disclosure what="about this data">
        <Text size="small" color="color.text.subtle">
          {words.about}
        </Text>
      </Disclosure>
      {props.canManage ? <Remove {...props} /> : null}
    </Stack>
  );
};

/** Part one of "Start here" on a new site: the whole loop on a sample world. */
export const SampleWorld = (props: SampleProps) => {
  const words = SAMPLE_WORLD_WORDS[shownWorld(props.status)];
  const tag = <SampleTag world="sample" label={words.tag} />;
  if (props.second)
    return (
      <Fold
        title={words.orTitle}
        summary={words.short}
        aside={tag}
        defaultOpen={props.status.state !== 'absent'}
      >
        <Body {...props} />
      </Fold>
    );
  return (
    <Box xcss={surface}>
      <Stack space="space.200">
        <Stack space="space.050">
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Heading size="small" as="h3">
              {words.title}
            </Heading>
            {tag}
          </Inline>
          <Text color="color.text.subtle">{words.short}</Text>
        </Stack>
        <Body {...props} />
      </Stack>
    </Box>
  );
};
