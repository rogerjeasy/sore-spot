import React, { useState } from 'react';
import {
  Box,
  Inline,
  Label,
  LoadingButton,
  Select,
  Stack,
  TextArea,
  Textfield,
} from '@forge/react';
import type { ChangeInput } from '../../../shared/api';
import type { CheckOptions } from '../../../shared/views/start';
import { Quiet } from '../../components/basics';
import { half } from '../../components/styles';
import type { CheckPrefill } from '../../links';

interface Props {
  options: CheckOptions | undefined;
  prefill: CheckPrefill;
  busy: boolean;
  onCheck: (change: ChangeInput) => void;
}

interface FileOption {
  label: string;
  value: string;
}

const toOption = (path: string, label?: string): FileOption => ({
  label: label ? `${path} · ${label}` : path,
  value: path,
});

/** The repository of the files picked, when they all come from one. */
function repositoryOf(
  paths: readonly string[],
  options: CheckOptions | undefined,
): string | undefined {
  const known = (options?.files ?? []).filter((file) => paths.includes(file.path));
  const repositories = new Set(known.map((file) => file.repository).filter(Boolean));
  return repositories.size === 1 ? [...repositories][0] : undefined;
}

interface WorkItemFieldProps {
  value: string;
  onChange: (value: string) => void;
}

const WorkItemField = ({ value, onChange }: WorkItemFieldProps) => (
  <Stack space="space.050">
    <Label labelFor="check-work-item">Work item (optional)</Label>
    <Textfield
      id="check-work-item"
      placeholder="A work item key, such as ABC-123"
      defaultValue={value}
      onChange={(event) => onChange(event.target.value)}
    />
    <Quiet>
      With a work item, this is that work’s check. Without one, it is a rehearsal and nothing is
      counted.
    </Quiet>
  </Stack>
);

interface FilesFieldProps {
  options: FileOption[];
  picked: FileOption[];
  typed: string;
  onPick: (picked: FileOption[]) => void;
  onType: (typed: string) => void;
}

const FilesField = ({ options, picked, typed, onPick, onType }: FilesFieldProps) => (
  <Stack space="space.050">
    <Label labelFor="check-files">Files you are about to change</Label>
    <Select
      inputId="check-files"
      isMulti
      options={options}
      value={picked}
      placeholder={
        options.length
          ? 'Pick from the files Sore Spot knows'
          : 'No files are known yet. Type them below.'
      }
      onChange={(chosen) => onPick((chosen as FileOption[] | null) ?? [])}
    />
    <TextArea
      aria-label="More file paths"
      placeholder="Or type file paths, one per line"
      defaultValue={typed}
      onChange={(event) => onType(event.target.value)}
    />
  </Stack>
);

/** What the person gives: the files they are about to change, and the work item, if there is one. */
export const CheckForm = ({ options, prefill, busy, onCheck }: Props) => {
  const [workItem, setWorkItem] = useState(prefill.workItem ?? '');
  const [picked, setPicked] = useState<FileOption[]>(prefill.path ? [toOption(prefill.path)] : []);
  const [typed, setTyped] = useState('');
  const fileOptions = (options?.files ?? []).map((file) => toOption(file.path, file.label));
  const submit = () => {
    const paths = [...picked.map((option) => option.value), ...typed.split('\n')].filter((path) =>
      path.trim(),
    );
    const repository = repositoryOf(paths, options) ?? prefill.repository;
    onCheck({ workItemKey: workItem.trim() || undefined, paths, repository });
  };
  return (
    <Stack space="space.150">
      <Inline space="space.200" shouldWrap rowSpace="space.150" alignBlock="start">
        <Box xcss={half}>
          <WorkItemField value={workItem} onChange={setWorkItem} />
        </Box>
        <Box xcss={half}>
          <FilesField
            options={fileOptions}
            picked={picked}
            typed={typed}
            onPick={setPicked}
            onType={setTyped}
          />
        </Box>
      </Inline>
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} onClick={submit}>
          Check this change
        </LoadingButton>
      </Inline>
    </Stack>
  );
};
