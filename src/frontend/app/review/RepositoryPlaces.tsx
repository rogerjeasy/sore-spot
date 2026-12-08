/**
 * Repositories a deployment record proposed: a change record in Jira Service Management
 * deployed the fix or a follow-up from them. Whole repositories, never files. Each waits for
 * the owner; approved, a change there gets a planning note, matched by repository only.
 */
import React, { useState } from 'react';
import { Inline, LoadingButton, SectionMessage, Stack, Text } from '@forge/react';
import type { ReviewPlace, ReviewView } from '../../../shared/views/review';
import { REPOSITORY_PLACE } from '../../../shared/words';
import { call } from '../../api';
import { Problem, Quiet } from '../../components/basics';
import { useRun } from '../../hooks/useRun';

interface Props {
  view: ReviewView;
  onChanged: () => void;
}

const nameOf = (place: ReviewPlace): string => place.label ?? place.repository ?? '';

const line = (place: ReviewPlace): string =>
  `repository: ${nameOf(place)} · whole repository, no file named · From ${place.reason ?? 'a deployment record'}`;

const mayDecide = (view: ReviewView): boolean =>
  view.canDecide && view.state !== 'healed' && view.state !== 'retired';

export const RepositoryPlaces = ({ view, onChanged }: Props) => {
  const { busy, error, run } = useRun();
  const [said, setSaid] = useState<string>();
  const repositories = view.places.filter((place) => place.kind === 'repo');
  const proposed = repositories.filter((place) => place.status === 'proposed');
  const approved = repositories.filter((place) => place.status === 'approved');
  if (repositories.length === 0 && !said) return null;
  const decide = (entryId: string, approve: boolean) =>
    void run(async () => {
      const done = await call('decideRepositoryPlace', {
        soreSpotId: view.soreSpotId,
        entryId,
        approve,
      });
      setSaid(done.message);
      onChanged();
    });
  return (
    <SectionMessage appearance="discovery" title={REPOSITORY_PLACE.proposedTitle}>
      <Stack space="space.100">
        {proposed.length > 0 ? <Quiet>{REPOSITORY_PLACE.proposedLead}</Quiet> : null}
        {proposed.map((place) => (
          <Stack key={place.id} space="space.050">
            <Text>{line(place)}</Text>
            {mayDecide(view) ? (
              <Inline space="space.100">
                <LoadingButton isLoading={busy} onClick={() => decide(place.id, true)}>
                  Approve the repository
                </LoadingButton>
                <LoadingButton
                  appearance="subtle"
                  isLoading={busy}
                  onClick={() => decide(place.id, false)}
                >
                  Turn it down
                </LoadingButton>
              </Inline>
            ) : null}
          </Stack>
        ))}
        {approved.length > 0 ? (
          <Quiet>{`${REPOSITORY_PLACE.approvedLead} ${approved.map(nameOf).join(', ')}.`}</Quiet>
        ) : null}
        {said ? <Text>{said}</Text> : null}
        <Problem message={error} />
      </Stack>
    </SectionMessage>
  );
};
