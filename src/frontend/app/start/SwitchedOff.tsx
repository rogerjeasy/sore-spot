/** What is switched off on this site, folded: none of it stops Sore Spot. */
import React from 'react';
import { Stack, Text } from '@forge/react';
import { plural } from '../../../shared/format';
import type { SwitchedOffNote } from '../../../shared/switchedOff';
import { Quiet } from '../../components/basics';
import { Fold } from '../../components/Fold';

export const SwitchedOff = ({ notes }: { notes: SwitchedOffNote[] }) =>
  notes.length ? (
    <Fold
      title={`${plural(notes.length, 'thing')} off on this site`}
      summary="None of it stops Sore Spot from working."
    >
      <Stack space="space.150">
        {notes.map((note) => (
          <Stack key={note.key} space="space.025">
            <Text weight="semibold">{note.title}</Text>
            <Quiet>{note.line}</Quiet>
          </Stack>
        ))}
      </Stack>
    </Fold>
  ) : null;
