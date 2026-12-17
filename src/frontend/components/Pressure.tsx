/** Pressure on one follow-up: counted, never estimated. Used on the work item and in the app. */
import { ConfirmLive } from './ConfirmLive';
import React, { useState } from 'react';
import { Box, Heading, Inline, LoadingButton, Lozenge, Stack, Text } from '@forge/react';
import { byWhom, followUpAge, incidentDate, plural, times } from '../../shared/format';
import type { DeploymentStatus, PressurePanel } from '../../shared/views/pressure';
import { LABEL, SENTENCE, WORD_TIP } from '../../shared/words';
import { call } from '../api';
import { useRun } from '../hooks/useRun';
import { asksUntilLine, compactLine, NO_COUNTS_YET, rankLine } from '../../shared/pressureWords';
import { cameBackShort } from '../../shared/cameBackWords';
import { historyNote } from '../../shared/historyWords';
import { deploymentButtonLine } from '../../shared/healingWords';
import { Notice, Person, Problem, Quiet, Row, SampleTag, WorkItemLink } from './basics';
import { Disclosure } from './Disclosure';
import { HandToAgent } from './HandToAgent';
import { HealedOutcome } from './HealedOutcome';
import { sunken, surface } from './styles';
import { TargetBar, TargetMark } from './Target';

interface Props {
  panel: PressurePanel;
  onChanged: () => void;
  narrow?: boolean;
}

const Summary = ({ panel }: { panel: PressurePanel }) => (
  <Inline space="space.075" alignBlock="baseline" shouldWrap>
    <Text>{`${followUpAge(panel)} ·`}</Text>
    <Person person={panel.owner} />
    {panel.priorityName ? <Text>{`· labelled ${panel.priorityName}`}</Text> : null}
    {panel.declined ? <Lozenge>Closed without being done</Lozenge> : null}
    {panel.cameBack ? (
      <>
        {/* The short form, as on the board: a lozenge never cuts its words. */}
        <Lozenge appearance="removed" isBold>
          {cameBackShort(panel).lozenge}
        </Lozenge>
        <Quiet>{`(${cameBackShort(panel).note})`}</Quiet>
      </>
    ) : null}
  </Inline>
);

/** The three counts; a count at zero is left out, and all three at zero are said once. */
const Counts = ({ panel, narrow }: { panel: PressurePanel; narrow: boolean }) => (
  <Stack space="space.100">
    <Text weight="semibold">In the last 30 days</Text>
    {panel.runInto || panel.plansChanged || panel.workWaiting ? null : (
      <Quiet>{NO_COUNTS_YET}</Quiet>
    )}
    {panel.runInto ? (
      <Row label={LABEL.runInto} narrow={narrow} tip={WORD_TIP.hit}>
        <Stack space="space.025">
          <Text>{`${times(panel.runInto)}, ${byWhom(panel.byPeople, panel.byAgents)}`}</Text>
          {panel.fromHistory ? <Quiet>{historyNote(panel.fromHistory)}</Quiet> : null}
        </Stack>
      </Row>
    ) : null}
    {panel.plansChanged ? (
      <Row label={LABEL.plansChanged} narrow={narrow}>
        <Text>{String(panel.plansChanged)}</Text>
      </Row>
    ) : null}
    {panel.workWaiting ? (
      <Row label={LABEL.workWaiting} narrow={narrow}>
        <Inline space="space.100" shouldWrap>
          <Text>{String(panel.workWaiting)}</Text>
          {panel.waitingItems.map((item) => (
            <WorkItemLink key={item.id} item={item} />
          ))}
        </Inline>
      </Row>
    ) : null}
  </Stack>
);

const Ahead = ({ panel }: { panel: PressurePanel }) => (
  <Stack space="space.100">
    <Text weight="semibold">Ahead</Text>
    <Text>
      {panel.plannedInPath === null
        ? `${LABEL.plannedInPath}: could not be searched as you.`
        : `${LABEL.plannedInPath}: ${plural(panel.plannedInPath, 'work item')} not yet started`}
    </Text>
    {panel.sharedIncidents.length ? (
      <Text>
        {`${LABEL.sharedIncidents}: ${panel.sharedIncidents
          .map((incident) => `${incident.key} (${incidentDate(incident, true)})`)
          .join(' · ')}`}
      </Text>
    ) : null}
    {asksUntilLine(panel) ? <Text>{asksUntilLine(panel)}</Text> : null}
  </Stack>
);

/** Where it ranks, and why: how it compares with its neighbour on the measure between them. */
const Rank = ({ panel }: { panel: PressurePanel }) =>
  panel.rank > 0 ? <Text weight="medium">{panel.comparison ?? rankLine(panel)}</Text> : null;

/** What the button does: above it on a page, folded under it at the panel's width. */
const Explain = ({
  status,
  narrow,
  before = false,
}: {
  status: DeploymentStatus;
  narrow: boolean;
  before?: boolean;
}) => {
  if (before === narrow) return null;
  return narrow ? (
    <Disclosure what="what the button does">
      <Quiet>{deploymentButtonLine(status)}</Quiet>
    </Disclosure>
  ) : (
    <Quiet>{deploymentButtonLine(status)}</Quiet>
  );
};

/** The test pipeline: a named person records a deployment. The ordinary rule then decides. */
const Deployment = ({ panel, onChanged, narrow = false }: Props) => {
  const { deployment } = panel;
  const { busy, error, run } = useRun();
  const [said, setSaid] = useState<string>();
  const record = (state: 'successful' | 'rolled_back') => async () => {
    const done = await run(async () => {
      const result = await call('recordDeployment', { followUpId: panel.followUp.id, state });
      setSaid(result.message);
    });
    if (done) onChanged();
  };
  return (
    <Box xcss={narrow ? undefined : sunken}>
      <Stack space="space.100">
        {deployment.latest ? (
          <Text>{`${panel.followUp.key} · ${deployment.latest.line}`}</Text>
        ) : null}
        {deployment.canRecord ? <Explain status={deployment} narrow={narrow} before /> : null}
        {!deployment.canRecord && deployment.reason ? <Quiet>{deployment.reason}</Quiet> : null}
        <Inline space="space.100" shouldWrap>
          {deployment.canRecord ? (
            <LoadingButton appearance="primary" isLoading={busy} onClick={record('successful')}>
              Record a production deployment
            </LoadingButton>
          ) : null}
          {deployment.canRollBack ? (
            <LoadingButton isLoading={busy} onClick={record('rolled_back')}>
              Record a rollback
            </LoadingButton>
          ) : null}
        </Inline>
        {said ? <Notice>{<Text>{said}</Text>}</Notice> : null}
        {deployment.canRecord ? <Explain status={deployment} narrow={narrow} /> : null}
        <Problem message={error} />
        <ConfirmLive panel={panel} onChanged={onChanged} />
      </Stack>
    </Box>
  );
};

/**
 * At the panel's width: the target and one line of counts, the button that ends it, and the
 * rest folded. The verdict above it already says what this work item is.
 */
const NarrowPressure = ({ panel, onChanged }: Props) => (
  <Stack space="space.150">
    {panel.done ? null : (
      <Stack space="space.075">
        {panel.declined ? null : (
          <Inline>
            <TargetMark target={panel.target} />
          </Inline>
        )}
        <Text>{compactLine(panel)}</Text>
      </Stack>
    )}
    {panel.outcome ? <HealedOutcome outcome={panel.outcome} onChanged={onChanged} narrow /> : null}
    <Deployment panel={panel} onChanged={onChanged} narrow />
    {panel.done ? null : (
      <Disclosure what="what it costs, in full">
        <Stack space="space.150">
          <Counts panel={panel} narrow />
          <Ahead panel={panel} />
          <Rank panel={panel} />
          {panel.declined || panel.proposedOnly ? null : (
            <HandToAgent panel={panel} onChanged={onChanged} />
          )}
          <Quiet>{SENTENCE.fieldsAreCopies}</Quiet>
        </Stack>
      </Disclosure>
    )}
  </Stack>
);

export const Pressure = ({ panel, onChanged, narrow = false }: Props) =>
  narrow ? (
    <NarrowPressure panel={panel} onChanged={onChanged} />
  ) : (
    <Box xcss={surface}>
      <Stack space="space.150">
        <Inline spread="space-between" alignBlock="center" shouldWrap>
          <Heading size="xsmall" as="h3">
            {panel.done ? 'This follow-up counts toward healing' : 'What this follow-up costs'}
          </Heading>
          <SampleTag world={panel.world} />
        </Inline>
        <WorkItemLink item={panel.followUp} withTitle />
        {panel.done ? null : (
          <>
            {/* Why it ranks where it does comes first: the reason the page was opened. */}
            <Rank panel={panel} />
            <Summary panel={panel} />
            {panel.declined ? null : <TargetBar target={panel.target} />}
            <Counts panel={panel} narrow={false} />
            <Ahead panel={panel} />
            {panel.declined || panel.proposedOnly ? null : (
              <HandToAgent panel={panel} onChanged={onChanged} />
            )}
          </>
        )}
        {panel.outcome ? (
          <HealedOutcome outcome={panel.outcome} onChanged={onChanged} narrow={false} />
        ) : null}
        <Deployment panel={panel} onChanged={onChanged} />
        <Quiet>{SENTENCE.fieldsAreCopies}</Quiet>
      </Stack>
    </Box>
  );
