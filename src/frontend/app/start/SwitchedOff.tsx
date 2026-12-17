/** What is switched off on this site, under "More": none of it stops Sore Spot. */
import React from 'react';
import { Stack, Text } from '@forge/react';
import type { SwitchedOffNote } from '../../../shared/switchedOff';
import { Quiet } from '../../components/basics';

export const SwitchedOff = ({ notes }: { notes: SwitchedOffNote[] }) => (
  <Stack space="space.150">
    <Quiet>None of it stops Sore Spot from working.</Quiet>
    {notes.map((note) => (
      <Stack key={note.key} space="space.025">
        <Text weight="semibold">{note.title}</Text>
        <Quiet>{note.line}</Quiet>
      </Stack>
    ))}
  </Stack>
);
