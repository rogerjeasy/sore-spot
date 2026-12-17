import React, { useState } from 'react';
import {
  Inline,
  Label,
  LoadingButton,
  Lozenge,
  Select,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import { noProjectLine, REMOVE, removeOwnWhat } from '../../../shared/startWords';
import type { DemoStatus, OwnIncidentInput, ProjectOption } from '../../../shared/views/start';
import { Quiet } from '../../components/basics';
import { ConfirmButton } from '../../components/ConfirmButton';
import { Disclosure } from '../../components/Disclosure';
import { Fold } from '../../components/Fold';
import { DemoStatusLine, isBusy } from './DemoStatusLine';
import type { MadeProps } from './OwnIncidentMade';
import { OwnIncidentMade } from './OwnIncidentMade';

interface Props extends MadeProps {
  projects: ProjectOption[];
  /** Where a project can come from when the list is empty. */
  sample: { loading: boolean; canLoad: boolean };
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
    Makes three linked work items: your incident (resolved, most severe priority), its fix (done)
    and its follow-up (open). Nothing else on the site changes.
  </Text>
);

const ProjectField = ({
  projects,
  sample,
  onChange,
}: Pick<Props, 'projects' | 'sample'> & { onChange: (id: string) => void }) => (
  <Stack space="space.050">
    <Label labelFor="project">Project to make the records in</Label>
    {projects.length === 0 ? (
      <Text>{noProjectLine(sample)}</Text>
    ) : (
      <Select
        inputId="project"
        options={projects.map((project) => ({
          label: `${project.name} (${project.key})`,
          value: project.id,
        }))}
        placeholder="Choose a project"
        onChange={(option) => onChange(option?.value ?? '')}
      />
    )}
  </Stack>
);

/** The keys of the work items made, for the question asked before they are deleted. */
const madeKeys = ({ records }: DemoStatus): string[] =>
  [records?.incident, records?.fix, records?.followUp].flatMap((item) => (item ? [item.key] : []));

const EMPTY_FORM: OwnIncidentInput = { whatBroke: '', promised: '', service: '', projectId: '' };

const Form = ({
  projects,
  sample,
  busy,
  status,
  onMake,
}: Pick<Props, 'projects' | 'sample' | 'busy' | 'status' | 'onMake'>) => {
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
        label="What the follow-up must do"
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
      <ProjectField projects={projects} sample={sample} onChange={set('projectId')} />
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

/** The fold's lozenge: how far the visitor's own incident has gone round the loop. */
const progressMark = ({ status, progress }: Pick<Props, 'status' | 'progress'>) => {
  if (status.state !== 'ready') return undefined;
  const done = [progress?.reviewed, progress?.answered, progress?.healed].filter(Boolean).length;
  return (
    <Lozenge appearance={done === 3 ? 'success' : 'inprogress'}>{`${done} of 3 done`}</Lozenge>
  );
};

/** Folded at the foot of "Start here": real records from two lines of text, and one button to remove them. */
export const OwnIncident = (props: Props) => {
  const { status, busy, onRemove } = props;
  const ready = status.state === 'ready';
  return (
    <Fold
      title="Make your own incident"
      summary="Two lines of text become a real incident, fix and follow-up on this site."
      aside={progressMark(props)}
      defaultOpen={isBusy(status) || status.state === 'failed'}
    >
      <DemoStatusLine
        status={status}
        loading="Creating the incident, the fix and the follow-up"
        removing="Removing the records"
      />
      {ready ? <OwnIncidentMade {...props} /> : <Form {...props} />}
      {ready || status.state === 'failed' ? (
        <Inline space="space.150" alignBlock="baseline" shouldWrap>
          <ConfirmButton
            words={REMOVE.own}
            what={removeOwnWhat(madeKeys(status))}
            appearance="subtle"
            isLoading={busy}
            onConfirm={onRemove}
          />
          <Quiet>Deletes the work items it made and the sore spot.</Quiet>
        </Inline>
      ) : null}
      <Disclosure what="how to do it by hand">
        <Quiet>
          Resolve an incident in Jira and link its follow-up work to it. Sore Spot proposes a sore
          spot within a few minutes.
        </Quiet>
      </Disclosure>
    </Fold>
  );
};
