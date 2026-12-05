/**
 * The hunt on the review page (architecture, section 10.2). The owner asks; an agent that has
 * the repository takes the brief, searches, and reports. What it finds waits in the places
 * list below, like any reported place, until the owner approves or removes each one.
 */
import React, { useState } from 'react';
import { Button, Inline, LoadingButton, SectionMessage, Stack, Text } from '@forge/react';
import { formatDate, personName, plural } from '../../../shared/format';
import type { HuntView } from '../../../shared/views/hunt';
import type { ReviewView } from '../../../shared/views/review';
import { call } from '../../api';
import { Problem, Quiet } from '../../components/basics';
import { useRun } from '../../hooks/useRun';

const HOW =
  'In your coding agent, with the repository open, ask: “Take the next Sore Spot hunt.” It fetches the brief, searches the code by itself, and reports each place with one line of why.';

function statusLine(hunt: HuntView): string {
  const asked = `Asked for by ${personName(hunt.requestedBy)} on ${formatDate(hunt.requestedAt)}.`;
  if (hunt.status === 'open') return `${asked} Waiting for an agent.`;
  if (hunt.status === 'taken')
    return `${asked} An agent took the brief on ${formatDate(hunt.takenAt ?? '')}.`;
  if (hunt.status === 'closed') return `${asked} Closed before an agent reported.`;
  const found = hunt.proposed
    ? `${plural(hunt.proposed, 'place')} proposed, in the list below.`
    : 'Nothing new was found.';
  return `Reported on ${formatDate(hunt.reportedAt ?? '')}: ${found}`;
}

const isWaiting = (hunt?: HuntView): boolean => hunt?.status === 'open' || hunt?.status === 'taken';

interface Props {
  view: ReviewView;
  onChanged: () => void;
}

export const Hunt = ({ view, onChanged }: Props) => {
  const { busy, error, run } = useRun();
  const [said, setSaid] = useState<string>();
  const act = (name: 'requestHunt' | 'closeHunt') =>
    void run(async () => {
      setSaid((await call(name, { soreSpotId: view.soreSpotId })).message);
      onChanged();
    });
  const speaks = view.state === 'open' || view.state === 'accepted';
  if (!speaks && !view.hunt) return null;
  const waiting = isWaiting(view.hunt);
  return (
    <SectionMessage appearance="discovery" title="Hunt for the same cause elsewhere">
      <Stack space="space.100">
        <Quiet>
          An agent searches the code for other places where this cause lives. It sees the “Watch
          for” words and the places already known, never the incident’s story.
        </Quiet>
        {view.hunt ? <Text>{statusLine(view.hunt)}</Text> : null}
        {waiting ? <Quiet>{HOW}</Quiet> : null}
        {said ? <Text>{said}</Text> : null}
        <Problem message={error} />
        {view.canDecide && speaks ? (
          <Inline space="space.100">
            {waiting ? (
              <Button appearance="subtle" isDisabled={busy} onClick={() => act('closeHunt')}>
                Close the hunt
              </Button>
            ) : (
              <LoadingButton isLoading={busy} onClick={() => act('requestHunt')}>
                Ask for a hunt
              </LoadingButton>
            )}
          </Inline>
        ) : null}
      </Stack>
    </SectionMessage>
  );
};
