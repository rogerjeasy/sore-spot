/**
 * Places reported for the owner to decide: files the fix changed, reported by an agent or
 * proposed by a merged pull request, and places a hunt found with the same cause. The files of
 * one pull request can be approved together, by the owner, with their name.
 */
import React, { useState } from 'react';
import { LoadingButton, SectionMessage, Stack, Text } from '@forge/react';
import { isReportedFile } from '../../../shared/domain';
import { formatDate, personName } from '../../../shared/format';
import type { ReviewPlace, ReviewView } from '../../../shared/views/review';
import { call } from '../../api';
import { Problem } from '../../components/basics';
import { useRun } from '../../hooks/useRun';

const fromPullRequest = (place: ReviewPlace): boolean =>
  place.source === 'pull_request' && Boolean(place.reason);

const line = (place: ReviewPlace): string => {
  if (fromPullRequest(place))
    return `${place.path ?? ''} · changed by the fix · From ${place.reason ?? ''}, ${formatDate(place.addedAt)}`;
  const by = place.addedBy ? `, for ${personName(place.addedBy)}` : '';
  const what =
    place.kind === 'rhyme'
      ? `same cause, found by a hunt: ${place.reason ?? ''}`
      : 'changed by the fix';
  return `${place.path ?? ''} · ${what} · reported by an agent${by}, ${formatDate(place.addedAt)}`;
};

/** "pull request #12 in acme/payments" → "pull request #12", for the button. */
const shortName = (pullRequest: string): string => pullRequest.replace(/ in .*$/, '');

interface ApproveProps {
  view: ReviewView;
  pullRequests: string[];
  onApproved: (pullRequest: string) => void;
}

const ApproveButtons = ({ view, pullRequests, onApproved }: ApproveProps) => {
  const { busy, error, run } = useRun();
  const [said, setSaid] = useState<string>();
  const approve = (pullRequest: string) =>
    void run(async () => {
      const done = await call('approvePullRequestFiles', {
        soreSpotId: view.soreSpotId,
        pullRequest,
      });
      setSaid(done.message);
      onApproved(pullRequest);
    });
  return (
    <Stack space="space.075">
      {pullRequests.map((pullRequest) => (
        <LoadingButton key={pullRequest} isLoading={busy} onClick={() => approve(pullRequest)}>
          {`Approve all from ${shortName(pullRequest)}`}
        </LoadingButton>
      ))}
      {said ? <Text>{said}</Text> : null}
      <Problem message={error} />
    </Stack>
  );
};

const mayDecide = (view: ReviewView): boolean =>
  view.canDecide && view.state !== 'healed' && view.state !== 'retired';

export const ReportedFiles = ({ view }: { view: ReviewView }) => {
  // Approved here, before the page reads the sore spot again: no longer waiting.
  const [approved, setApproved] = useState<string[]>([]);
  const reported = view.places
    .filter(isReportedFile)
    .filter((place) => !(fromPullRequest(place) && approved.includes(place.reason ?? '')));
  const pullRequests = [...new Set(reported.filter(fromPullRequest).map((p) => p.reason ?? ''))];
  if (reported.length === 0 && approved.length === 0) return null;
  return (
    <SectionMessage appearance="discovery" title="Reported files, waiting for you">
      <Stack space="space.075">
        {reported.map((place) => (
          <Text key={place.id}>{line(place)}</Text>
        ))}
        {reported.length > 0 ? (
          <Text>
            They are in the list below and warn nobody yet. Save the review to approve them, or
            remove a file to turn it down.
          </Text>
        ) : null}
        {mayDecide(view) ? (
          <ApproveButtons
            view={view}
            pullRequests={pullRequests}
            onApproved={(pullRequest) => setApproved([...approved, pullRequest])}
          />
        ) : null}
      </Stack>
    </SectionMessage>
  );
};
