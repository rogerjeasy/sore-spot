/**
 * Pairing the pull request check with a code host (architecture 10.8, option B). The
 * Bitbucket companion, or the GitHub Action, calls Sore Spot through one signed address; a
 * Jira admin pairs each GitHub repository or Bitbucket workspace, with a secret of its own.
 */
import React, { useState } from 'react';
import {
  CodeBlock,
  Inline,
  Label,
  LoadingButton,
  SectionMessage,
  Select,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import {
  bridgeStatusLine,
  pairingName,
  pairingWhen,
  pastingSteps,
  SHARED_LINE,
} from '../../shared/bridge/pairingWords';
import type { CodeHost } from '../../shared/bridge/scope';
import { SCOPE_WORDS } from '../../shared/bridge/scope';
import type { BridgePairing, BridgeView, ScopedPairingView } from '../../shared/views/bridge';
import { call } from '../api';
import { Loading, Problem, Quiet } from '../components/basics';
import { ConfirmButton } from '../components/ConfirmButton';
import { useLoad } from '../hooks/useLoad';
import { useRun } from '../hooks/useRun';
import { Group } from './Group';
import { PublicRepository } from './PublicRepository';

/** Shown once: the secret is never read back. */
const Pasted = ({ pairing }: { pairing: BridgePairing }) => (
  <SectionMessage appearance="warning" title="Copy these now: the secret is not shown again">
    <Stack space="space.100">
      {pastingSteps(pairing).map((line) => (
        <Text key={line}>{line}</Text>
      ))}
      <Text>The address:</Text>
      <CodeBlock text={pairing.url} language="text" showLineNumbers={false} shouldWrapLongLines />
      <Text>The secret:</Text>
      <CodeBlock text={pairing.secret} language="text" showLineNumbers={false} />
    </Stack>
  </SectionMessage>
);

const REMOVE_WORDS = {
  button: 'Remove',
  title: 'Remove this pairing?',
  confirm: 'Remove',
  cancel: 'Keep it',
};

interface RowProps {
  name: string;
  when: string;
  canEdit: boolean;
  busy: boolean;
  onRenew?: () => void;
  onRemove: () => void;
  isPublic?: boolean;
  /** Absent for a pairing of many repositories: it is always public. */
  onPublic?: (isPublic: boolean) => void;
}

const PairingRow = ({ name, when, canEdit, busy, onRenew, onRemove, ...rest }: RowProps) => (
  <Inline space="space.150" alignBlock="center" shouldWrap>
    <Stack space="space.025">
      <Text weight="semibold">{name}</Text>
      <Quiet>{when}</Quiet>
      <PublicRepository
        id={name}
        isPublic={rest.isPublic !== false}
        canEdit={canEdit}
        busy={busy}
        onChange={rest.onPublic}
      />
    </Stack>
    {canEdit && onRenew ? (
      <LoadingButton appearance="subtle" isLoading={busy} onClick={onRenew}>
        New secret
      </LoadingButton>
    ) : null}
    {canEdit ? (
      <ConfirmButton
        words={REMOVE_WORDS}
        what={`${name}: its requests are refused from now on, and its checks pass and say nothing was checked.`}
        appearance="subtle"
        isLoading={busy}
        onConfirm={onRemove}
      />
    ) : null}
  </Inline>
);

const HOST_OPTIONS = (['github', 'bitbucket'] as const).map((host) => ({
  label: SCOPE_WORDS[host],
  value: host,
}));

const PLACEHOLDER: Record<CodeHost, string> = {
  github: 'owner/name, such as acme/payments',
  bitbucket: 'the workspace id, such as acme',
};

const PairForm = ({
  busy,
  onPair,
}: {
  busy: boolean;
  onPair: (host: CodeHost, scope: string) => void;
}) => {
  // Uncontrolled fields: what is typed is kept here, and never sent until "Pair".
  const [host, setHost] = useState<CodeHost>('github');
  const [scope, setScope] = useState('');
  return (
    <Stack space="space.100">
      <Label labelFor="pair-host">Code host</Label>
      <Select
        inputId="pair-host"
        options={HOST_OPTIONS}
        defaultValue={HOST_OPTIONS[0]}
        onChange={(option) => setHost(option?.value === 'bitbucket' ? 'bitbucket' : 'github')}
      />
      <Label labelFor="pair-scope">{SCOPE_WORDS[host]}</Label>
      <Textfield
        id="pair-scope"
        placeholder={PLACEHOLDER[host]}
        defaultValue=""
        onChange={(event) => setScope(event.target.value)}
      />
      <Inline>
        <LoadingButton
          appearance="primary"
          isLoading={busy}
          isDisabled={!scope.trim()}
          onClick={() => onPair(host, scope)}
        >
          Pair a code host
        </LoadingButton>
      </Inline>
    </Stack>
  );
};

interface PairingsProps {
  view: BridgeView;
  busy: boolean;
  onRenew: (pairing: ScopedPairingView) => void;
  onRemove: (id: string) => void;
  onPublic: (id: string, isPublic: boolean) => void;
}

const Pairings = ({ view, busy, onRenew, onRemove, onPublic }: PairingsProps) => (
  <Stack space="space.100">
    {view.shared ? (
      <PairingRow
        name={SHARED_LINE}
        when={pairingWhen(view.shared)}
        canEdit={view.canEdit}
        busy={busy}
        onRemove={() => onRemove('shared')}
      />
    ) : null}
    {view.pairings.map((pairing) => (
      <PairingRow
        key={pairing.id}
        name={pairingName(pairing)}
        when={pairingWhen(pairing)}
        canEdit={view.canEdit}
        busy={busy}
        onRenew={() => onRenew(pairing)}
        onRemove={() => onRemove(pairing.id)}
        isPublic={pairing.publicRepository}
        onPublic={
          pairing.host === 'github' ? (isPublic) => onPublic(pairing.id, isPublic) : undefined
        }
      />
    ))}
  </Stack>
);

/** Opened at once when a page sent the reader here to pair a code host. */
export const PullRequestCheck = ({ defaultOpen = false }: { defaultOpen?: boolean }) => {
  const { data, error, loading, setData } = useLoad(() => call('getBridge'));
  const [pairing, setPairing] = useState<BridgePairing>();
  const { busy, error: failed, run } = useRun();
  if (loading && !data) return <Loading label="Reading the pairing" />;
  if (!data) return <Problem message={error} />;
  const pair = (host: CodeHost, scope: string) =>
    void run(async () => {
      const made = await call('pairBridge', { host, scope });
      setPairing(made);
      setData(made);
    });
  const remove = (id: string) =>
    void run(async () => {
      setPairing(undefined);
      setData(await call('unpairBridge', { id }));
    });
  const setPublic = (id: string, publicRepository: boolean) =>
    void run(async () => setData(await call('setBridgePublic', { id, publicRepository })));
  return (
    <Group
      title="The pull request check, in a code host: Bitbucket or GitHub"
      defaultOpen={defaultOpen}
    >
      <Text>{bridgeStatusLine(data)}</Text>
      <Quiet>Each change here applies at once: “Save settings” does not cover it.</Quiet>
      <Quiet>
        The Bitbucket companion app, or the GitHub Action, checks each pull request with the same
        check as everywhere else, and holds the merge while an answer is needed. A merged pull
        request proposes its files to the incident’s owner. On GitHub, a deploy workflow can also
        report a production deployment, and the ordinary healing rule decides. Each GitHub
        repository or Bitbucket workspace is paired with a secret of its own, good for it alone, and
        reaches Sore Spot through one public address that accepts only signed requests. Because of
        that address, Sore Spot is not eligible for “Runs on Atlassian”.
      </Quiet>
      <Pairings
        view={data}
        busy={busy}
        onRenew={(each) => pair(each.host, each.scope)}
        onRemove={remove}
        onPublic={setPublic}
      />
      {pairing ? <Pasted pairing={pairing} /> : null}
      <Problem message={failed} />
      {data.canEdit ? (
        <PairForm busy={busy} onPair={pair} />
      ) : (
        <Quiet>Only a Jira admin can pair the pull request check.</Quiet>
      )}
    </Group>
  );
};
