/** Above the history: the stopgaps that healing has made safe to remove. */
import React from 'react';
import { Box, Heading, Stack } from '@forge/react';
import type { StopgapNote } from '../../../shared/views/healing';
import { LABEL } from '../../../shared/words';
import { StopgapNoteView } from '../../components/StopgapNote';
import { sunken } from '../../components/styles';

interface Props {
  notes: StopgapNote[];
  onChanged: () => void;
}

export const Stopgaps = ({ notes, onChanged }: Props) =>
  notes.length === 0 ? null : (
    <Box xcss={sunken}>
      <Stack space="space.150">
        <Heading size="xsmall" as="h3">
          {`${LABEL.stopgapsThatCanGo} (${notes.length})`}
        </Heading>
        {notes.map((note) => (
          <StopgapNoteView key={note.soreSpotId} note={note} onChanged={onChanged} />
        ))}
      </Stack>
    </Box>
  );
