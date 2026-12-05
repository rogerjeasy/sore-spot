import React, { useState } from 'react';
import {
  Button,
  Inline,
  Label,
  List,
  ListItem,
  LoadingButton,
  Select,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import type { DemoStatus, OwnIncidentInput, ProjectOption } from '../../../shared/views/start';
import { Quiet, WorkItemLink } from '../../components/basics';
import { Section } from '../../components/Section';
import { DemoStatusLine, isBusy } from './DemoStatusLine';

interface Props {
  status: DemoStatus;
  projects: ProjectOption[];
  busy: boolean;
  onMake: (input: OwnIncidentInput) => void;
  onRemove: () => void;
  onReview: (soreSpotId: string) => void;
}

interface FieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

const Field = ({ id, label, placeholder, value, onChange }: FieldProps) => (
  <Stack space="space.050">
    <Label labelFor={id}>{label}</Label>
    <Textfield
      id={id}
      placeholder={placeholder}
      defaultValue={value}
      onChange={(event) => onChange(event.target.value)}
    />
  </Stack>
);

const WILL_CREATE = [
  'one incident, resolved and assigned to you, at this site’s most severe priority, with your first line as its title;',
  'one work item for the fix, done;',
  'one work item for the follow-up, open, with your second line as its title;',
  'the links between them. Nothing else on your site is changed.',
];

const WillCreate = () => (
  <Stack space="space.050">
    <Text weight="semibold">Sore Spot will create, as real records on this site:</Text>
    <List type="unordered">
      {WILL_CREATE.map((line) => (
        <ListItem key={line}>
          <Text>{line}</Text>
        </ListItem>
      ))}
    </List>
  </Stack>
);

const ProjectField = ({
  projects,
  onChange,
}: {
  projects: ProjectOption[];
  onChange: (id: string) => void;
}) => (
  <Stack space="space.050">
    <Label labelFor="project">Project to make the records in</Label>
    <Select
      inputId="project"
      options={projects.map((project) => ({
        label: `${project.name} (${project.key})`,
        value: project.id,
      }))}
      placeholder="Choose a project"
      onChange={(option) => onChange(option?.value ?? '')}
    />
  </Stack>
);

const EMPTY_FORM: OwnIncidentInput = { whatBroke: '', promised: '', service: '', projectId: '' };

const Form = ({
  projects,
  busy,
  status,
  onMake,
}: Pick<Props, 'projects' | 'busy' | 'status' | 'onMake'>) => {
  const [form, setForm] = useState(EMPTY_FORM);
  const set = (name: keyof OwnIncidentInput) => (value: string) =>
    setForm((current) => ({ ...current, [name]: value }));
  const complete = form.whatBroke.trim() && form.promised.trim() && form.projectId;
  return (
    <Stack space="space.150">
      <Field
        id="what-broke"
        label="What broke"
        placeholder="Customers could not log in for 20 minutes"
        value={form.whatBroke}
        onChange={set('whatBroke')}
      />
      <Field
        id="promised"
        label="What was promised"
        placeholder="Rotate the login certificate automatically"
        value={form.promised}
        onChange={set('promised')}
      />
      <Field
        id="service"
        label="The service it affected (optional)"
        placeholder="Login"
        value={form.service}
        onChange={set('service')}
      />
      <ProjectField projects={projects} onChange={set('projectId')} />
      <WillCreate />
      <Inline>
        <LoadingButton
          appearance="primary"
          isLoading={busy}
          isDisabled={!complete || isBusy(status)}
          onClick={() => onMake(form)}
        >
          Make this incident
        </LoadingButton>
      </Inline>
    </Stack>
  );
};

const Made = ({ status, onReview }: Pick<Props, 'status' | 'onReview'>) => {
  const { incident, fix, followUp, soreSpotId } = status.records ?? {};
  return (
    <Stack space="space.100">
      <Text weight="semibold">Created on this site</Text>
      {incident ? <WorkItemLink item={incident} withTitle /> : null}
      {fix ? <WorkItemLink item={fix} withTitle /> : null}
      {followUp ? <WorkItemLink item={followUp} withTitle /> : null}
      <Text>
        A sore spot is proposed. Review it: approve your own words and name a file. Then check a
        change against that file, and record a deployment on the follow-up.
      </Text>
      {soreSpotId ? (
        <Inline>
          <Button appearance="primary" onClick={() => onReview(soreSpotId)}>
            Review your sore spot
          </Button>
        </Inline>
      ) : null}
    </Stack>
  );
};

/** Part three of "Start here": real records from two lines of text, and one button to remove them. */
export const OwnIncident = (props: Props) => {
  const { status, busy, onRemove } = props;
  const ready = status.state === 'ready';
  return (
    <Section
      title="3. Make your own incident"
      lead="Two lines of text become real records on this site. From there, everything is the ordinary path."
    >
      <DemoStatusLine
        status={status}
        loading="Creating the incident, the fix and the follow-up"
        removing="Removing the records"
      />
      {ready ? <Made {...props} /> : <Form {...props} />}
      {ready || status.state === 'failed' ? (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <LoadingButton appearance="subtle" isLoading={busy} onClick={onRemove}>
            Remove everything this made
          </LoadingButton>
          <Quiet>Deletes the work items it made and the sore spot.</Quiet>
        </Inline>
      ) : null}
      <Quiet>
        Prefer to do it by hand? Resolve an incident in Jira, link its follow-up work to it, and
        Sore Spot proposes a sore spot within a few minutes.
      </Quiet>
    </Section>
  );
};
