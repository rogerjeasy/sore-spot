import React, { useEffect, useState } from 'react';
import { Heading, Inline, LoadingButton, Stack, Text } from '@forge/react';
import type { Audience } from '../../shared/domain';
import { formatDate } from '../../shared/format';
import type { Switch, TeamSettings } from '../../shared/settings';
import type { SettingsView } from '../../shared/views/settings';
import { AGENT_LINE_MEANING, PRESSURE_FIELD_NAME } from '../../shared/words';
import { call } from '../api';
import { Loading, Notice, Problem, Quiet } from '../components/basics';
import type { Option } from '../components/Choice';
import { Choice } from '../components/Choice';
import { Section } from '../components/Section';
import { useLoad } from '../hooks/useLoad';
import { useRun } from '../hooks/useRun';
import { Fact, Levels, Names } from './fields';

type Change = (changes: Partial<TeamSettings>) => void;
interface PartProps {
  view: SettingsView;
  team: TeamSettings;
  isDisabled: boolean;
  change: Change;
}

const AUDIENCES: ReadonlyArray<Option<Audience | 'auto'>> = [
  { label: 'Everyone, unless the incident has a security level', value: 'auto' },
  { label: 'Everyone who works on the code', value: 'shared' },
  { label: 'Only people who may see the incident', value: 'limited' },
];

const PIPELINE: ReadonlyArray<Option<Switch>> = [
  { label: 'Offer it only when no pipeline reports to Jira', value: 'auto' },
  { label: 'Always offer it', value: 'on' },
  { label: 'Never offer it', value: 'off' },
];

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Stack space="space.150">
    <Heading size="xsmall" as="h3">
      {title}
    </Heading>
    {children}
  </Stack>
);

const Records = ({ team, isDisabled, change }: PartProps) => (
  <Group title="How this site keeps its records">
    <Names
      id="incident-types"
      label="Work types that are incidents"
      values={team.incidentTypes}
      isDisabled={isDisabled}
      onChange={(incidentTypes) => change({ incidentTypes })}
    />
    <Names
      id="incident-labels"
      label="Labels that mark an incident"
      hint="For a site that keeps incidents as ordinary work items."
      values={team.incidentLabels}
      isDisabled={isDisabled}
      onChange={(incidentLabels) => change({ incidentLabels })}
    />
    <Names
      id="follow-up-labels"
      label="Labels that mark a follow-up"
      values={team.followUpMarking.labels}
      isDisabled={isDisabled}
      onChange={(labels) => change({ followUpMarking: { ...team.followUpMarking, labels } })}
    />
    <Names
      id="follow-up-links"
      label="Link types that mark a follow-up"
      hint="Until a rule matches, every linked work item that is not done is shown as a possible follow-up."
      values={team.followUpMarking.linkTypes}
      isDisabled={isDisabled}
      onChange={(linkTypes) => change({ followUpMarking: { ...team.followUpMarking, linkTypes } })}
    />
    <Names
      id="fix-labels"
      label="Labels that mark the fix"
      values={team.fixMarking.labels}
      isDisabled={isDisabled}
      onChange={(labels) => change({ fixMarking: { ...team.fixMarking, labels } })}
    />
    <Names
      id="declined"
      label="Resolutions and statuses that mean “closed without being done”"
      hint="A declined follow-up never counts. Its sore spot stays open."
      values={team.declinedNames}
      isDisabled={isDisabled}
      onChange={(declinedNames) => change({ declinedNames })}
    />
  </Group>
);

const Asking = ({ view, team, isDisabled, change }: PartProps) => (
  <Group title="When an answer is asked for, and how far an agent may go alone">
    <Names
      id="priority-order"
      label="Priorities as severity, most severe first"
      hint={`Left empty, the site’s own order is used: ${view.site.priorityOrder.join(', ')}.`}
      values={team.priorityOrder}
      isDisabled={isDisabled}
      onChange={(priorityOrder) => change({ priorityOrder })}
    />
    <Levels
      id="answer-levels"
      label="Ask for an answer at this many of the most severe levels"
      value={team.answerLevels}
      order={view.priorityOrder}
      isDisabled={isDisabled}
      onChange={(answerLevels) => change({ answerLevels })}
    />
    <Levels
      id="confirm-levels"
      label="A person must confirm an agent’s answer at this many levels"
      value={team.confirmLevels}
      order={view.priorityOrder}
      isDisabled={isDisabled}
      onChange={(confirmLevels) => change({ confirmLevels })}
    />
    <Quiet>{`Confirm: ${AGENT_LINE_MEANING.confirm} Tell: ${AGENT_LINE_MEANING.tell} Both lift by themselves when the sore spot heals.`}</Quiet>
    <Choice
      id="default-audience"
      label="Who may read a new sore spot’s card, until its owner decides"
      options={AUDIENCES}
      value={team.defaultAudience}
      isDisabled={isDisabled}
      onChange={(defaultAudience) => change({ defaultAudience })}
    />
  </Group>
);

const Site = ({ view, team, isDisabled, change }: PartProps) => {
  const { site } = view;
  const fields =
    site.pressureFields.runInto && site.pressureFields.workWaiting ? 'found' : 'not found yet';
  return (
    <Group title="What Sore Spot found on this site">
      <Fact
        label="A code host reports commits to Jira"
        value={site.hasCodeHost ? 'yes' : 'no. Every follow-up is taken to have code'}
      />
      <Fact
        label="A pipeline reports deployments to Jira"
        value={site.hasDeploymentInfo ? 'yes' : 'no'}
      />
      <Fact
        label="The test pipeline (“Record a production deployment”)"
        value={view.testPipelineOn ? 'offered' : 'not offered'}
      />
      <Choice
        id="test-pipeline"
        label="When to offer the test pipeline"
        options={PIPELINE}
        value={team.testPipeline}
        isDisabled={isDisabled}
        onChange={(testPipeline) => change({ testPipeline })}
      />
      <Fact
        label={`The fields “${PRESSURE_FIELD_NAME.runInto}” and “${PRESSURE_FIELD_NAME.workWaiting}”`}
        value={fields}
      />
      <Quiet>
        Add the two fields to a screen, a board card or a filter to sort the backlog by pressure.
        They are copies; the panel on the work item is the source.
      </Quiet>
      {site.detectedAt ? (
        <Quiet>{`Looked at on ${formatDate(site.detectedAt)}. Sore Spot looks again every day.`}</Quiet>
      ) : null}
    </Group>
  );
};

/** The team's rules. Everyone may read them; a Jira admin may change them. */
export const SettingsPage = () => {
  const { data, error, loading, setData } = useLoad(() => call('getSettings'));
  const [team, setTeam] = useState<TeamSettings>();
  const [saves, setSaves] = useState(0);
  const { busy, error: failed, run } = useRun();
  useEffect(() => {
    if (data) setTeam(data.team);
  }, [data]);
  if (loading && !data) return <Loading label="Reading the rules" />;
  if (!data || !team) return <Problem message={error} />;
  const parts: PartProps = {
    view: data,
    team,
    isDisabled: !data.canEdit || busy,
    change: (changes) => setTeam({ ...team, ...changes }),
  };
  const save = () =>
    void run(async () => {
      const view = await call('saveSettings', team);
      setData(view);
      setTeam(view.team);
      setSaves(saves + 1);
    });
  return (
    <Section
      title="Rules"
      lead="How Sore Spot reads this site’s records, when it asks for an answer, and how far an agent may go alone."
    >
      {data.canEdit ? null : (
        <Quiet>Only a Jira admin can change the rules. Everyone can read them.</Quiet>
      )}
      {/* The fields are uncontrolled: after a save they start again from what was stored. */}
      <Stack key={saves} space="space.300">
        <Records {...parts} />
        <Asking {...parts} />
        <Site {...parts} />
      </Stack>
      <Problem message={failed ?? error} />
      {saves > 0 ? (
        <Notice>
          <Text>Saved. The new rules apply from the next check.</Text>
        </Notice>
      ) : null}
      {data.canEdit ? (
        <Inline>
          <LoadingButton appearance="primary" isLoading={busy} onClick={save}>
            Save the rules
          </LoadingButton>
        </Inline>
      ) : null}
    </Section>
  );
};
