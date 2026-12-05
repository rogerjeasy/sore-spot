/**
 * The model's draft beside the owner's words (decision Y3). Only a start: the owner adopts
 * it into the fields, edits it, or ignores it. Nothing is shown to anyone until approved.
 */
import React, { useEffect, useState } from 'react';
import { Button, Inline, LoadingButton, SectionMessage, Stack, Text } from '@forge/react';
import { plural } from '../../../shared/format';
import type { DraftingView, ReviewView } from '../../../shared/views/review';
import { call } from '../../api';
import { Problem, Quiet } from '../../components/basics';
import { useRun } from '../../hooks/useRun';

/** While the queue writes a draft, the page asks again every few seconds. */
const POLL_MS = 4000;

function usePoll(active: boolean, reload: () => void) {
  useEffect(() => {
    if (!active) return undefined;
    const timer = setTimeout(reload, POLL_MS);
    return () => clearTimeout(timer);
  });
}

const left = (drafting: DraftingView): number => Math.max(0, drafting.cap - drafting.used);

type Latest = NonNullable<DraftingView['latest']>;

const Draft = ({ latest, onUse }: { latest: Latest; onUse: (latest: Latest) => void }) => (
  <Stack space="space.075">
    <Text weight="semibold">What happened</Text>
    <Text>{latest.whatHappened}</Text>
    <Text weight="semibold">What to watch for</Text>
    <Text>{latest.watchFor}</Text>
    {latest.signs ? <Quiet>{`What it looks like in code: ${latest.signs}`}</Quiet> : null}
    <Inline>
      <Button onClick={() => onUse(latest)}>Use these words</Button>
    </Inline>
  </Stack>
);

interface Props {
  view: ReviewView;
  editable: boolean;
  onUse: (words: Latest) => void;
  reload: () => void;
}

export const ModelDraft = ({ view, editable, onUse, reload }: Props) => {
  const { drafting } = view;
  const { busy, error, run } = useRun();
  const [asked, setAsked] = useState(false);
  usePoll(drafting.pending, reload);
  if (!editable) return null;
  if (!drafting.on)
    return <Quiet>Drafting by Forge’s model is off on this site. Write the words yourself.</Quiet>;
  const ask = () =>
    void run(async () => {
      await call('requestDraft', { soreSpotId: view.soreSpotId });
      setAsked(true);
      reload();
    });
  const canAsk = !drafting.pending && left(drafting) > 0;
  return (
    <SectionMessage appearance="discovery" title="A draft by Forge’s model">
      <Stack space="space.100">
        <Quiet>
          From the incident’s own text. Only you see it, and it becomes the card’s words only if you
          use it and approve.
        </Quiet>
        {drafting.pending || (asked && !drafting.latest) ? <Text>Writing a draft…</Text> : null}
        {drafting.failed ? <Quiet>{drafting.failed}</Quiet> : null}
        {drafting.latest && !drafting.pending ? (
          <Draft latest={drafting.latest} onUse={onUse} />
        ) : null}
        <Problem message={error} />
        <Inline space="space.100" alignBlock="center">
          {canAsk ? (
            <LoadingButton appearance="subtle" isLoading={busy} onClick={ask}>
              {drafting.latest ? 'Ask for another draft' : 'Draft the words'}
            </LoadingButton>
          ) : null}
          <Quiet>{`${plural(left(drafting), 'draft')} left for this sore spot.`}</Quiet>
        </Inline>
      </Stack>
    </SectionMessage>
  );
};
