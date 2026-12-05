/**
 * Pairing the pull request check (architecture 10.8, option B). The Bitbucket companion
 * calls Sore Spot through one signed address; a Jira admin makes the address and its secret.
 */
import React, { useState } from 'react';
import {
  Button,
  CodeBlock,
  Inline,
  LoadingButton,
  SectionMessage,
  Stack,
  Text,
} from '@forge/react';
import { formatDate } from '../../shared/format';
import type { BridgePairing, BridgeView } from '../../shared/views/bridge';
import { call } from '../api';
import { Loading, Problem, Quiet } from '../components/basics';
import { useLoad } from '../hooks/useLoad';
import { useRun } from '../hooks/useRun';
import { Group } from './Group';

const statusLine = (view: BridgeView): string =>
  view.paired
    ? `Paired on ${formatDate(view.pairedAt ?? '')}${view.pairedBy ? ` by ${view.pairedBy}` : ''}.`
    : 'Not paired. No pull request is checked.';

/** Shown once: the secret is never read back. */
const Pasted = ({ pairing }: { pairing: BridgePairing }) => (
  <SectionMessage appearance="warning" title="Copy these now: the secret is not shown again">
    <Stack space="space.100">
      <Text>
        In Bitbucket, open Workspace settings, then Forge apps, then Sore Spot for Bitbucket. Paste
        both, and save.
      </Text>
      <CodeBlock text={pairing.url} language="text" showLineNumbers={false} shouldWrapLongLines />
      <CodeBlock text={pairing.secret} language="text" showLineNumbers={false} />
    </Stack>
  </SectionMessage>
);

interface ActionsProps {
  view: BridgeView;
  busy: boolean;
  onPair: () => void;
  onUnpair: () => void;
}

const Actions = ({ view, busy, onPair, onUnpair }: ActionsProps) =>
  view.canEdit ? (
    <Inline space="space.100">
      <LoadingButton isLoading={busy} onClick={onPair}>
        {view.paired ? 'Pair again, with a new secret' : 'Pair with Bitbucket'}
      </LoadingButton>
      {view.paired ? (
        <Button appearance="subtle" isDisabled={busy} onClick={onUnpair}>
          Unpair
        </Button>
      ) : null}
    </Inline>
  ) : (
    <Quiet>Only a Jira admin can pair the pull request check.</Quiet>
  );

export const PullRequestCheck = () => {
  const { data, error, loading, setData } = useLoad(() => call('getBridge'));
  const [pairing, setPairing] = useState<BridgePairing>();
  const { busy, error: failed, run } = useRun();
  if (loading && !data) return <Loading label="Reading the pairing" />;
  if (!data) return <Problem message={error} />;
  const pair = () =>
    void run(async () => {
      const made = await call('pairBridge');
      setPairing(made);
      setData(made);
    });
  const unpair = () =>
    void run(async () => {
      setPairing(undefined);
      setData(await call('unpairBridge'));
    });
  return (
    <Group title="The pull request check, in Bitbucket">
      <Text>{statusLine(data)}</Text>
      <Quiet>
        The companion app checks each pull request with the same check as everywhere else, and holds
        the merge while an answer is needed. It reaches Sore Spot through one public address that
        accepts only requests signed with this secret. Because of that address, Sore Spot is not
        eligible for “Runs on Atlassian”.
      </Quiet>
      {pairing ? <Pasted pairing={pairing} /> : null}
      <Problem message={failed} />
      <Actions view={data} busy={busy} onPair={pair} onUnpair={unpair} />
    </Group>
  );
};
