/**
 * Pairing the pull request check with a code host (architecture 10.8, option B). The
 * Bitbucket companion, or the GitHub Action, calls Sore Spot through one signed address; a
 * Jira admin makes the address and its secret.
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
        In Bitbucket: open Workspace settings, then Forge apps, then Sore Spot for Bitbucket. Paste
        both, and save.
      </Text>
      <Text>
        In GitHub: open the repository's Settings, then Secrets and variables, then Actions. Make
        two repository secrets: SORE_SPOT_BRIDGE_URL with the address, and SORE_SPOT_BRIDGE_SECRET
        with the secret.
      </Text>
      <Text>The address:</Text>
      <CodeBlock text={pairing.url} language="text" showLineNumbers={false} shouldWrapLongLines />
      <Text>The secret:</Text>
      <CodeBlock text={pairing.secret} language="text" showLineNumbers={false} />
      <Text>Both code hosts use the same pair. Pairing again replaces it in both places.</Text>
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
        {view.paired ? 'Pair again, with a new secret' : 'Pair a code host'}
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
    <Group title="The pull request check, in a code host: Bitbucket or GitHub">
      <Text>{statusLine(data)}</Text>
      <Quiet>
        The Bitbucket companion app, or the GitHub Action, checks each pull request with the same
        check as everywhere else, and holds the merge while an answer is needed. A merged pull
        request proposes its files to the incident’s owner. On GitHub, a deploy workflow can also
        report a production deployment, and the ordinary healing rule decides. Each reaches Sore
        Spot through one public address that accepts only requests signed with this secret. Because
        of that address, Sore Spot is not eligible for “Runs on Atlassian”.
      </Quiet>
      {pairing ? <Pasted pairing={pairing} /> : null}
      <Problem message={failed} />
      <Actions view={data} busy={busy} onPair={pair} onUnpair={unpair} />
    </Group>
  );
};
