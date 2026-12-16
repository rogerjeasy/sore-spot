/** The visitor's own incident once made: its records, and the ordinary path through it. */
import React from 'react';
import { Button, Inline, Stack, Text } from '@forge/react';
import { START_AGAIN } from '../../../shared/startWords';
import type { DemoStatus, LoopProgress } from '../../../shared/views/start';
import { WorkItemLink } from '../../components/basics';
import type { Step } from './StepList';
import { StepList } from './StepList';

export interface MadeProps {
  status: DemoStatus;
  progress?: LoopProgress;
  onReview: (soreSpotId: string) => void;
  onCheck: () => void;
  onOpenFollowUp: (followUpId: string) => void;
}

const stepsOf = (progress?: LoopProgress): Step[] => [
  {
    key: 'review',
    text: 'Review your sore spot: approve your own words and name a file the fix changed.',
    done: progress?.reviewed ?? false,
  },
  {
    key: 'check',
    text: 'Check a change against that file, with any work item, and answer the card.',
    done: progress?.answered ?? false,
  },
  {
    key: 'deploy',
    text: 'Open the follow-up and record a production deployment. The sore spot heals by the same rule as any other.',
    done: progress?.healed ?? false,
  },
];

const CLOSED = {
  title: 'Your own incident went round the loop',
  children: (
    <Text>
      Its history says the deployment was recorded by hand, by you. A rollback on the follow-up
      reopens it.
    </Text>
  ),
};

type NextStep = 'review' | 'check' | 'deploy' | 'none';

/** The step to do next is the one primary button. */
const nextStep = (progress?: LoopProgress): NextStep => {
  if (progress?.healed) return 'none';
  if (!progress?.reviewed) return 'review';
  return progress.answered ? 'deploy' : 'check';
};

const Actions = ({ status, progress, onReview, onCheck, onOpenFollowUp }: MadeProps) => {
  const { soreSpotId, followUp } = status.records ?? {};
  const next = nextStep(progress);
  const look = (step: NextStep) => (step === next ? 'primary' : 'default');
  return (
    <Inline space="space.100" shouldWrap>
      {soreSpotId ? (
        <Button appearance={look('review')} onClick={() => onReview(soreSpotId)}>
          {progress?.reviewed ? 'Open your sore spot' : 'Review your sore spot'}
        </Button>
      ) : null}
      <Button appearance={look('check')} onClick={onCheck}>
        Check a change
      </Button>
      {followUp ? (
        <Button appearance={look('deploy')} onClick={() => onOpenFollowUp(followUp.id)}>
          Open the follow-up
        </Button>
      ) : null}
    </Inline>
  );
};

export const OwnIncidentMade = (props: MadeProps) => {
  const { incident, fix, followUp } = props.status.records ?? {};
  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Text weight="semibold">Created on this site</Text>
        {incident ? <WorkItemLink item={incident} withTitle /> : null}
        {fix ? <WorkItemLink item={fix} withTitle /> : null}
        {followUp ? <WorkItemLink item={followUp} withTitle /> : null}
      </Stack>
      <StepList
        title="From here, the ordinary path"
        steps={stepsOf(props.progress)}
        closed={CLOSED}
        startAgain={START_AGAIN.own}
      />
      <Actions {...props} />
    </Stack>
  );
};
