import React, { useEffect, useState } from 'react';
import { Inline, LoadingButton, Stack, Text } from '@forge/react';
import { formatDate } from '../../shared/format';
import type { Switch, TeamSettings } from '../../shared/settings';
import { SETTINGS_CARDS } from '../../shared/pageWords';
import { PRESSURE_FIELD_NAME } from '../../shared/words';
import { call } from '../api';
import { Loading, Notice, Problem, Quiet } from '../components/basics';
import type { Option } from '../components/Choice';
import { Choice } from '../components/Choice';
import { Section } from '../components/Section';
import { useLoad } from '../hooks/useLoad';
import { useRun } from '../hooks/useRun';
import { Asking } from './Asking';
import { Extras } from './Extras';
import { Fact, Names } from './fields';
import type { PartProps } from './Group';
import { Group } from './Group';
import { PullRequestCheck } from './PullRequestCheck';
import { Targets } from './Targets';
import { UnnamedRepository } from './UnnamedRepository';

const PIPELINE: ReadonlyArray<Option<Switch>> = [
  { label: 'Only on sample data and incidents made on Start here', value: 'auto' },
  { label: 'Also on this site’s own follow-ups', value: 'on' },
];

const PIPELINE_WHY =
  'A deployment recorded by hand is written into Jira’s own deployment records, beside your real pipeline’s. So on this site’s own follow-ups it is off unless you turn it on. Turn it on only if no pipeline reports to Jira and you want people to record production deployments by hand.';

const Records = ({ team, isDisabled, change }: PartProps) => (
  <Group
    title="How this site keeps its records"
    summary="Which work types and labels mark an incident, a follow-up and a fix."
  >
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
      id="follow-up-types"
      label="Work types that are a follow-up wherever they are linked"
      hint="Jira Service Management's Problem is here by default: the root cause is fixed there."
      values={team.followUpMarking.workTypes}
      isDisabled={isDisabled}
      onChange={(workTypes) => change({ followUpMarking: { ...team.followUpMarking, workTypes } })}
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

const Site = ({ view, team, isDisabled, change }: PartProps) => {
  const { site } = view;
  const fields =
    site.pressureFields.runInto && site.pressureFields.workWaiting ? 'found' : 'not found yet';
  return (
    <Group
      title="What Sore Spot found on this site"
      summary="Code host, pipeline, deployments by hand, and the two Jira fields."
    >
      <Fact
        label="A code host reports commits to Jira"
        value={site.hasCodeHost ? 'yes' : 'no. Every follow-up is taken to have code'}
      />
      <Fact
        label="A pipeline reports deployments to Jira"
        value={site.hasDeploymentInfo ? 'yes' : 'no'}
      />
      <Fact
        label="Recording a production deployment by hand"
        value={view.testPipelineOn ? 'offered on every follow-up' : 'offered on sample data only'}
      />
      <Choice
        id="test-pipeline"
        label="Where to offer “Record a production deployment”"
        options={PIPELINE}
        value={team.testPipeline === 'on' ? 'on' : 'auto'}
        isDisabled={isDisabled}
        onChange={(testPipeline) => change({ testPipeline })}
      />
      <Quiet>{PIPELINE_WHY}</Quiet>
      <UnnamedRepository view={view} team={team} isDisabled={isDisabled} change={change} />
      <Fact
        label={`The fields “${PRESSURE_FIELD_NAME.runInto}” and “${PRESSURE_FIELD_NAME.workWaiting}”`}
        value={fields}
      />
      <Quiet>
        Add the two fields to a screen, a board card or a filter to sort the backlog by what each
        follow-up costs. They are copies; the panel on the work item is the source.
      </Quiet>
      {site.detectedAt ? (
        <Quiet>{`Looked at on ${formatDate(site.detectedAt)}. Sore Spot looks again every day.`}</Quiet>
      ) : null}
    </Group>
  );
};

interface SaveProps {
  saved: boolean;
  canEdit: boolean;
  busy: boolean;
  onSave: () => void;
}

/** What a save did, and the button, for a Jira admin. */
const Save = ({ saved, canEdit, busy, onSave }: SaveProps) => (
  <>
    {saved ? (
      <Notice>
        <Text>Rules saved. They apply from the next check.</Text>
      </Notice>
    ) : null}
    {canEdit ? (
      <Inline space="space.150" alignBlock="center" shouldWrap>
        <LoadingButton appearance="primary" isLoading={busy} onClick={onSave}>
          {SETTINGS_CARDS.rules.button}
        </LoadingButton>
        <Quiet>{SETTINGS_CARDS.rules.save}</Quiet>
      </Inline>
    ) : null}
  </>
);

/**
 * The team's rules. Everyone may read them; a Jira admin may change them. A page that sends
 * the reader here to pair a code host opens with pairing first, already unfolded.
 */
export const SettingsPage = ({ openPairing = false }: { openPairing?: boolean }) => {
  const { data, error, loading, setData } = useLoad(() => call('getSettings'));
  const [team, setTeam] = useState<TeamSettings>();
  const [saves, setSaves] = useState(0);
  const { busy, error: failed, run } = useRun();
  useEffect(() => {
    if (data) setTeam(data.team);
  }, [data]);
  if (loading && !data) return <Loading label="Reading the settings" />;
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
  const pullRequests = (
    <Section title={SETTINGS_CARDS.pullRequest.title} lead={SETTINGS_CARDS.pullRequest.lead}>
      <PullRequestCheck defaultOpen={openPairing} />
    </Section>
  );
  return (
    <Stack space="space.300">
      {openPairing ? pullRequests : null}
      <Section title={SETTINGS_CARDS.rules.title} lead={SETTINGS_CARDS.rules.lead}>
        {data.canEdit ? null : (
          <Quiet>Only a Jira admin can change these settings. Everyone can read them.</Quiet>
        )}
        {/* The fields are uncontrolled: after a save they start again from what was stored. */}
        <Stack key={saves} space="space.150">
          <Records {...parts} />
          <Asking {...parts} />
          <Targets {...parts} />
          <Extras {...parts} />
          <Site {...parts} />
        </Stack>
        <Problem message={failed ?? error} />
        <Save saved={saves > 0} canEdit={data.canEdit} busy={busy} onSave={save} />
      </Section>
      {openPairing ? null : pullRequests}
    </Stack>
  );
};
