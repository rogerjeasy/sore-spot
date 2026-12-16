import React, { useState } from 'react';
import { Box, Button, Inline, Stack, Text } from '@forge/react';
import type { FileInput, RhymeInput } from '../../../shared/views/review';
import { TextInput } from '../../components/Choice';
import { grow, sunken } from '../../components/styles';

type Place = FileInput | RhymeInput;

interface EditorProps<T extends Place> {
  kind: 'file' | 'rhyme';
  places: T[];
  isDisabled: boolean;
  onChange: (places: T[]) => void;
}

const BLANK = {
  file: { path: '', label: '' },
  rhyme: { path: '', label: '', reason: '', watchFor: '' },
} as const;
const ADD = { file: 'Add a file', rhyme: 'Add a file with the same cause' } as const;

interface RowProps {
  id: string;
  place: Place;
  isDisabled: boolean;
  onChange: (changes: Partial<RhymeInput>) => void;
  onRemove: () => void;
}

const PlaceRow = ({ id, place, isDisabled, onChange, onRemove }: RowProps) => (
  <Box xcss={sunken}>
    <Stack space="space.100">
      <Inline space="space.150" shouldWrap rowSpace="space.100" alignBlock="end">
        <Box xcss={grow}>
          <TextInput
            id={`${id}-path`}
            label="File path"
            placeholder="services/checkout/payment_retry.py"
            value={place.path}
            isDisabled={isDisabled}
            onChange={(path) => onChange({ path })}
          />
        </Box>
        <Box xcss={grow}>
          <TextInput
            id={`${id}-label`}
            label="What people call it (optional)"
            placeholder="Checkout payment retry"
            value={place.label ?? ''}
            isDisabled={isDisabled}
            onChange={(label) => onChange({ label })}
          />
        </Box>
        <Button appearance="subtle" isDisabled={isDisabled} onClick={onRemove}>
          Remove
        </Button>
      </Inline>
      {'reason' in place ? (
        <>
          <TextInput
            id={`${id}-reason`}
            label="Why the same cause lives here, in one line"
            placeholder="It sends a payment request that is not safe to repeat."
            value={place.reason}
            isDisabled={isDisabled}
            onChange={(reason) => onChange({ reason })}
          />
          <TextInput
            id={`${id}-watch`}
            label="What to watch for in this file (optional)"
            value={place.watchFor ?? ''}
            isDisabled={isDisabled}
            onChange={(watchFor) => onChange({ watchFor })}
          />
        </>
      ) : null}
    </Stack>
  </Box>
);

/** Files and same-cause places. Both only match once the owner has approved them. */
export function PlacesEditor<T extends Place>({
  kind,
  places,
  isDisabled,
  onChange,
}: EditorProps<T>) {
  // The fields are uncontrolled, so removing a row starts the remaining rows afresh.
  const [removals, setRemovals] = useState(0);
  const remove = (index: number) => {
    setRemovals(removals + 1);
    onChange(places.filter((_, position) => position !== index));
  };
  const change = (index: number, changes: Partial<RhymeInput>) =>
    onChange(
      places.map((place, position) => (position === index ? { ...place, ...changes } : place)),
    );
  return (
    <Stack space="space.100">
      {places.length === 0 ? <Text color="color.text.subtle">None yet.</Text> : null}
      {places.map((place, index) => (
        <PlaceRow
          key={`${removals}-${index}`}
          id={`${kind}-${index}`}
          place={place}
          isDisabled={isDisabled}
          onChange={(changes) => change(index, changes)}
          onRemove={() => remove(index)}
        />
      ))}
      <Inline>
        <Button
          isDisabled={isDisabled}
          onClick={() => onChange([...places, { ...BLANK[kind] } as unknown as T])}
        >
          {ADD[kind]}
        </Button>
      </Inline>
    </Stack>
  );
}
