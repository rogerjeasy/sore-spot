/** What is switched off on this site, each with what Sore Spot does instead and what to do. */
import React from 'react';
import { Stack, Text } from '@forge/react';
import type { SwitchedOffNote } from '../../../shared/switchedOff';
import { Quiet } from '../../components/basics';
import { Section } from '../../components/Section';

export const SwitchedOff = ({ notes }: { notes: SwitchedOffNote[] }) =>
  notes.length ? (
    <Section
      title="What is off on this site"
      lead="Read from this site. Nothing here stops Sore Spot from working; each says what it does instead."
    >
      <Stack space="space.150">
        {notes.map((note) => (
          <Stack key={note.key} space="space.025">
            <Text weight="semibold">{note.title}</Text>
            <Quiet>{note.line}</Quiet>
          </Stack>
        ))}
      </Stack>
    </Section>
  ) : null;
