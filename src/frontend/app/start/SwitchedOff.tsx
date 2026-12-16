/** What is switched off on this site, each with what Sore Spot does instead and what to do. */
import React, { useState } from 'react';
import { Button, Stack, Text } from '@forge/react';
import { plural } from '../../../shared/format';
import type { SwitchedOffNote } from '../../../shared/switchedOff';
import { Quiet } from '../../components/basics';
import { Section } from '../../components/Section';

/** Closed by default: none of it stops Sore Spot, so it should not crowd the first screen. */
export const SwitchedOff = ({ notes }: { notes: SwitchedOffNote[] }) => {
  const [open, setOpen] = useState(false);
  if (!notes.length) return null;
  return (
    <Section
      title={`${plural(notes.length, 'thing')} off on this site`}
      lead="None of it stops Sore Spot from working."
      aside={
        <Button appearance="subtle" onClick={() => setOpen(!open)}>
          {open ? 'Hide what and why' : 'Show what and why'}
        </Button>
      }
    >
      {open ? (
        <Stack space="space.150">
          {notes.map((note) => (
            <Stack key={note.key} space="space.025">
              <Text weight="semibold">{note.title}</Text>
              <Quiet>{note.line}</Quiet>
            </Stack>
          ))}
        </Stack>
      ) : (
        <Quiet>{notes.map((note) => `${note.title}.`).join(' ')}</Quiet>
      )}
    </Section>
  );
};
