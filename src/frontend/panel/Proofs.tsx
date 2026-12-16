/** The quiet mark on a cure test: this work shows that an incident's cure works. */
import React from 'react';
import { Inline, Stack, Text } from '@forge/react';
import type { ProofNote } from '../../shared/views/panel';
import { Quiet, WorkItemLink } from '../components/basics';
import { Mark } from '../components/Mark';

const keepLine = (note: ProofNote): string =>
  note.state === 'healed'
    ? 'Its sore spot has healed. This test is what keeps it healed: removing it would let the cause come back unseen.'
    : 'When the sore spot heals, this test is what keeps it healed.';

export const Proofs = ({ notes }: { notes: ProofNote[] }) => (
  <Stack space="space.100">
    {notes.map((note) => (
      <Stack key={note.soreSpotId} space="space.050">
        <Inline space="space.075" alignBlock="baseline" shouldWrap>
          <Text weight="semibold">A test that guards a cure</Text>
          <Mark state={note.state} />
          <WorkItemLink item={note.incident} withTitle />
        </Inline>
        <Quiet>{keepLine(note)}</Quiet>
      </Stack>
    ))}
  </Stack>
);
