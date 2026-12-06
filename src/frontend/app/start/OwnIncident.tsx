import React, { useState } from 'react';
import { Button, Inline, Label, LoadingButton, Select, Stack, Text, Textfield } from '@forge/react';
import type { OwnIncidentInput, ProjectOption } from '../../../shared/views/start';
import { Quiet } from '../../components/basics';
import { Section } from '../../components/Section';
import { DemoStatusLine, isBusy } from './DemoStatusLine';
import type { MadeProps } from './OwnIncidentMade';
import { OwnIncidentMade } from './OwnIncidentMade';

interface Props extends MadeProps {
  projects: ProjectOption[];
  busy: boolean;
  onMake: (input: OwnIncidentInput) => void;
  onRemove: () => void;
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

/** What the button makes, in one line: three linked records, and nothing else. */
const WillCreate = () => (
  <Text size="small" color="color.text.subtle">
    Makes three linked records: your incident (resolved, at the most severe priority), its fix
    (done) and its follow-up (open). Nothing else on the site changes.
  </Text>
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

/** Part three of "Start here": real records from two lines of text, and one button to remove them. */
export const OwnIncident = (props: Props) => {
  const { status, busy, onRemove } = props;
  const ready = status.state === 'ready';
  const [open, setOpen] = useState(false);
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
      {ready ? <OwnIncidentMade {...props} /> : null}
      {!ready && (open || status.state !== 'absent') ? <Form {...props} /> : null}
      {!ready && !open && status.state === 'absent' ? (
        <Inline>
          <Button onClick={() => setOpen(true)}>Write your own incident</Button>
        </Inline>
      ) : null}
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
