/**
 * Renames an agent reported for this sore spot's places. Each waits here for the owner: once
 * confirmed, the new path matches as well as the old one; turned down, it matches nothing.
 */
import React, { useState } from 'react';
import { Inline, LoadingButton, SectionMessage, Stack, Text } from '@forge/react';
import { formatDate, personName } from '../../../shared/format';
import type { RenameView, ReviewView } from '../../../shared/views/review';
import { call } from '../../api';
import { Problem, Quiet } from '../../components/basics';
import { useRun } from '../../hooks/useRun';

interface Props {
  view: ReviewView;
  onChanged: () => void;
}

const line = (rename: RenameView): string => {
  const by = rename.reportedBy ? ` by ${personName(rename.reportedBy)}` : '';
  return `${rename.from} → ${rename.to} · reported${by}, ${formatDate(rename.at)}`;
};

export const Renames = ({ view, onChanged }: Props) => {
  const { busy, error, run } = useRun();
  const [said, setSaid] = useState<string>();
  if (view.renames.length === 0 && !said) return null;
  const decide = (renameId: string, approve: boolean) =>
    void run(async () => {
      const done = await call('decideRename', { soreSpotId: view.soreSpotId, renameId, approve });
      setSaid(done.message);
      onChanged();
    });
  return (
    <SectionMessage appearance="discovery" title="Renamed files, waiting for you">
      <Stack space="space.100">
        <Quiet>
          An agent reported that a file this sore spot names was renamed or moved. Until you
          confirm, the old path matches and the new one does not.
        </Quiet>
        {view.renames.map((rename) => (
          <Stack key={rename.id} space="space.050">
            <Text>{line(rename)}</Text>
            {view.canDecide ? (
              <Inline space="space.100">
                <LoadingButton isLoading={busy} onClick={() => decide(rename.id, true)}>
                  Confirm the new path
                </LoadingButton>
                <LoadingButton
                  appearance="subtle"
                  isLoading={busy}
                  onClick={() => decide(rename.id, false)}
                >
                  Turn it down
                </LoadingButton>
              </Inline>
            ) : null}
          </Stack>
        ))}
        {said ? <Text>{said}</Text> : null}
        <Problem message={error} />
      </Stack>
    </SectionMessage>
  );
};
