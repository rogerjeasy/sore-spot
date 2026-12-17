/** Above the history: the stopgaps that healing has made safe to remove. */
import React from 'react';
import { Box, Heading, Stack, Text } from '@forge/react';
import type { StopgapNote } from '../../../shared/views/healing';
import { LABEL, WORD_TIP } from '../../../shared/words';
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
        <Text size="small">{WORD_TIP.stopgap}</Text>
        {notes.map((note) => (
          <StopgapNoteView key={note.soreSpotId} note={note} onChanged={onChanged} />
        ))}
      </Stack>
    </Box>
  );
