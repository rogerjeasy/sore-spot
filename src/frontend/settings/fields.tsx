/** The inputs of the rules page. Each one edits one part of the team's settings. */
import React from 'react';
import { Stack, Text } from '@forge/react';
import { Quiet } from '../components/basics';
import { TextInput } from '../components/Choice';

interface NamesProps {
  id: string;
  label: string;
  hint?: string;
  values: string[];
  isDisabled: boolean;
  onChange: (values: string[]) => void;
}

const toNames = (text: string): string[] => text.split(',').map((name) => name.trim());

/** A short list of names, typed with commas between them. */
export const Names = ({ id, label, hint, values, isDisabled, onChange }: NamesProps) => (
  <Stack space="space.050">
    <TextInput
      id={id}
      label={label}
      value={values.join(', ')}
      isDisabled={isDisabled}
      onChange={(text) => onChange(toNames(text))}
    />
    {hint ? <Quiet>{hint}</Quiet> : null}
  </Stack>
);

interface LevelsProps {
  id: string;
  label: string;
  value: number;
  order: string[];
  isDisabled: boolean;
  onChange: (value: number) => void;
}

/** A number of severity levels, shown with the priorities it covers on this site. */
export const Levels = ({ id, label, value, order, isDisabled, onChange }: LevelsProps) => {
  const covered = order.slice(0, value);
  return (
    <Stack space="space.050">
      <TextInput
        id={id}
        label={label}
        value={String(value)}
        isDisabled={isDisabled}
        onChange={(text) => onChange(Number.parseInt(text, 10) || 0)}
      />
      <Quiet>
        {covered.length
          ? `On this site that is: ${covered.join(', ')}.`
          : 'On this site that is: no level.'}
      </Quiet>
    </Stack>
  );
};

export const Fact = ({ label, value }: { label: string; value: string }) => (
  <Text>{`${label}: ${value}`}</Text>
);
