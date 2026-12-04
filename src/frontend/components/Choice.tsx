import React from 'react';
import { Label, Select, Stack, TextArea, Textfield } from '@forge/react';

export interface Option<T extends string> {
  label: string;
  value: T;
}

interface ChoiceProps<T extends string> {
  id: string;
  label?: string;
  options: ReadonlyArray<Option<T>>;
  value: T;
  isDisabled?: boolean;
  onChange: (value: T) => void;
}

/** One choice among a few named options. */
export function Choice<T extends string>({
  id,
  label,
  options,
  value,
  isDisabled,
  onChange,
}: ChoiceProps<T>) {
  return (
    <Stack space="space.050">
      {label ? <Label labelFor={id}>{label}</Label> : null}
      <Select
        inputId={id}
        options={[...options]}
        value={options.find((option) => option.value === value)}
        isDisabled={isDisabled}
        onChange={(option) => option && onChange((option as Option<T>).value)}
      />
    </Stack>
  );
}

interface TextProps {
  id: string;
  label?: string;
  placeholder?: string;
  value: string;
  isDisabled?: boolean;
  /** More than one line, as for the words of a card. */
  long?: boolean;
  onChange: (value: string) => void;
}

/**
 * One labelled line, or a few lines, of text. The value given is where the field starts;
 * give the field a new key to start it again from a new value.
 */
export const TextInput = ({
  id,
  label,
  placeholder,
  value,
  isDisabled,
  long,
  onChange,
}: TextProps) => {
  // Uncontrolled: UI Kit sends every keystroke across a bridge, and a controlled field
  // would drop letters when someone types quickly.
  const shared = { id, placeholder, defaultValue: value, isDisabled };
  return (
    <Stack space="space.050">
      {label ? <Label labelFor={id}>{label}</Label> : null}
      {long ? (
        <TextArea {...shared} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <Textfield {...shared} onChange={(event) => onChange(event.target.value)} />
      )}
    </Stack>
  );
};
