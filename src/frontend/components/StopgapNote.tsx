/** A stopgap that may now go, and the offer to open its cleanup task. */
import React, { useState } from 'react';
import { Inline, LoadingButton, Lozenge, Stack, Text } from '@forge/react';
import type { StopgapNote } from '../../shared/views/healing';
import { LABEL, SENTENCE } from '../../shared/words';
import { call } from '../api';
import { useRun } from '../hooks/useRun';
import { Problem, Quiet, Row, WorkItemLink } from './basics';

interface Props {
  note: StopgapNote;
  onChanged: () => void;
  narrow?: boolean;
}

const OpenCleanup = ({ note, onChanged }: Props) => {
  const { busy, error, run } = useRun();
  const [said, setSaid] = useState<string>();
  const open = async () => {
    const done = await run(async () => {
      const result = await call('openCleanupTask', { soreSpotId: note.soreSpotId });
      setSaid(result.message);
    });
    if (done) onChanged();
  };
  return (
    <Stack space="space.050">
      <Inline>
        <LoadingButton spacing="compact" isLoading={busy} onClick={open}>
          Open the cleanup task
        </LoadingButton>
      </Inline>
      {said ? <Quiet>{said}</Quiet> : null}
      <Problem message={error} />
    </Stack>
  );
};

export const StopgapNoteView = ({ note, onChanged, narrow = false }: Props) => (
  <Row label={LABEL.stopgap} narrow={narrow}>
    <Inline space="space.075" alignBlock="center" shouldWrap>
      <Lozenge appearance="success">{LABEL.safeToRemove}</Lozenge>
      <Quiet>{`Left by ${note.incident.key} · ${note.incident.title}`}</Quiet>
    </Inline>
    <Text>{note.stopgap}</Text>
    <Quiet>{SENTENCE.stopgapMayGo}</Quiet>
    {note.cleanup ? (
      <Inline space="space.075" alignBlock="baseline" shouldWrap>
        <Quiet>{`${LABEL.cleanupTask}:`}</Quiet>
        <WorkItemLink item={note.cleanup} withTitle />
      </Inline>
    ) : null}
    {note.canOpen ? <OpenCleanup note={note} onChanged={onChanged} /> : null}
  </Row>
);
