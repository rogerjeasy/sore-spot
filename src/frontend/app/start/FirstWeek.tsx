/**
 * The first week on this site: five steps, each done or not from the records, each with one
 * button. Shown under "Your site" once the scan found something, until every step is done.
 */
import React from 'react';
import { Box, Button, Inline, Link, LoadingButton, Lozenge, Stack, Text } from '@forge/react';
import type { FirstWeekAction, FirstWeekFacts, FirstWeekStep } from '../../../shared/firstWeek';
import { firstWeekProgress, firstWeekSteps, showFirstWeek } from '../../../shared/firstWeek';
import { Quiet } from '../../components/basics';
import { numberColumn, surface } from '../../components/styles';

const ADMIN = 'https://admin.atlassian.com';

interface Props {
  facts: FirstWeekFacts;
  busy: boolean;
  /** A Jira admin only: reading the site again reads every incident as the app. */
  canScan: boolean;
  onAction: (action: Exclude<FirstWeekAction, 'agents'>) => void;
}

const Action = ({
  step,
  busy,
  canScan,
  onAction,
}: { step: FirstWeekStep } & Omit<Props, 'facts'>) => {
  if (step.action === 'agents')
    return (
      <Link href={ADMIN} openNewTab>
        {step.button}
      </Link>
    );
  if (step.action === 'scan')
    return canScan ? (
      <LoadingButton spacing="compact" isLoading={busy} onClick={() => onAction('scan')}>
        {step.button}
      </LoadingButton>
    ) : null;
  const action = step.action;
  return (
    <Button spacing="compact" onClick={() => onAction(action)}>
      {step.button}
    </Button>
  );
};

const StepRow = ({
  step,
  number,
  ...rest
}: { step: FirstWeekStep; number: number } & Omit<Props, 'facts'>) => (
  <Inline space="space.100" alignBlock="start">
    <Box xcss={numberColumn}>
      <Text weight="semibold">{`${number}.`}</Text>
    </Box>
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Text weight={step.done ? 'regular' : 'semibold'}>{step.title}</Text>
        {step.done ? <Lozenge appearance="success">✓ Done</Lozenge> : null}
      </Inline>
      {step.done ? null : (
        <>
          <Quiet>{step.detail}</Quiet>
          <Inline>
            <Action step={step} {...rest} />
          </Inline>
        </>
      )}
    </Stack>
  </Inline>
);

export const FirstWeek = ({ facts, ...rest }: Props) => {
  if (!showFirstWeek(facts)) return null;
  const steps = firstWeekSteps(facts);
  return (
    <Box xcss={surface}>
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="baseline" shouldWrap>
          <Text weight="semibold">Your first week</Text>
          <Quiet>{firstWeekProgress(steps)}</Quiet>
        </Inline>
        {steps.map((step, index) => (
          <StepRow key={step.id} step={step} number={index + 1} {...rest} />
        ))}
      </Stack>
    </Box>
  );
};
