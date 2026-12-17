/**
 * Pairing the pull request check with a code host (architecture 10.8, option B). The
 * Bitbucket companion, or the GitHub Action, calls Sore Spot through one signed address; a
 * Jira admin pairs each GitHub repository or Bitbucket workspace, with a secret of its own.
 */
import React, { useState } from 'react';
import {
  Checkbox,
  Inline,
  Label,
  LoadingButton,
  Select,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import {
  ALLOW_CHECK_SECRET_DEPLOYS,
  bridgeStatusLine,
  deploySecretLine,
  pairingName,
  pairingWhen,
  SHARED_LINE,
} from '../../shared/bridge/pairingWords';
import type { CodeHost } from '../../shared/bridge/scope';
import { SCOPE_WORDS } from '../../shared/bridge/scope';
import type {
  BridgeDeployPairing,
  BridgePairing,
  BridgeView,
  ScopedPairingView,
} from '../../shared/views/bridge';
import { call } from '../api';
import { Loading, Problem, Quiet } from '../components/basics';
import { useLoad } from '../hooks/useLoad';
import { useRun } from '../hooks/useRun';
import { Group } from './Group';
import { PairingRow, Pasted, PastedDeploy } from './PairingParts';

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
  onPair: (host: CodeHost, scope: string, allow: boolean) => void;
}) => {
  // Uncontrolled fields: what is typed is kept here, and never sent until "Pair".
  const [host, setHost] = useState<CodeHost>('github');
  const [scope, setScope] = useState('');
  const [allow, setAllow] = useState(false);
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
      {host === 'github' ? (
        <Checkbox
          name="allow-check-secret-deploys"
          label={ALLOW_CHECK_SECRET_DEPLOYS}
          isChecked={allow}
          onChange={(event) => setAllow(event.target.checked === true)}
        />
      ) : null}
      <Inline>
        <LoadingButton
          appearance="primary"
          isLoading={busy}
          isDisabled={!scope.trim()}
          onClick={() => onPair(host, scope, host === 'github' && allow)}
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
  onDeploySecret: (id: string) => void;
}

const deployOf = (pairing: ScopedPairingView, onDeploySecret: (id: string) => void) =>
  pairing.host === 'github'
    ? {
        line: deploySecretLine(pairing),
        made: Boolean(pairing.deploySecretAt),
        onMake: () => onDeploySecret(pairing.id),
        // Any branch's workflow can report a deployment: said as a warning, not in passing.
        warn: !pairing.deploySecretAt && pairing.checkSecretDeploys !== false,
      }
    : undefined;

const Pairings = ({ view, busy, onRenew, onRemove, onPublic, onDeploySecret }: PairingsProps) => (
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
        deploy={deployOf(pairing, onDeploySecret)}
      />
    ))}
  </Stack>
);

const About = () => (
  <Quiet>
    The Bitbucket companion app, or the GitHub Action, checks each pull request with the same check
    as everywhere else, and holds the merge while an answer is needed. A merged pull request
    proposes its files to the incident’s owner. On GitHub, a deploy workflow can also report a
    production deployment, and the ordinary healing rule decides: give each GitHub repository a
    deployment secret, kept in its protected production environment, so that a branch cannot report
    one. Each GitHub repository or Bitbucket workspace is paired with a secret of its own, good for
    it alone, and reaches Sore Spot through one public address that accepts only signed requests.
    Because of that address, Sore Spot is not eligible for “Runs on Atlassian”.
  </Quiet>
);

/** Opened at once when a page sent the reader here to pair a code host. */
export const PullRequestCheck = ({ defaultOpen = false }: { defaultOpen?: boolean }) => {
  const { data, error, loading, setData } = useLoad(() => call('getBridge'));
  // What was just made, shown once: a pairing's secret, or a deployment secret.
  const [shown, setShown] = useState<{ pairing?: BridgePairing; deploy?: BridgeDeployPairing }>({});
  const { busy, error: failed, run } = useRun();
  if (loading && !data) return <Loading label="Reading the pairing" />;
  if (!data) return <Problem message={error} />;
  const pair = (host: CodeHost, scope: string, allowCheckSecretDeploys = false) =>
    void run(async () => {
      const made = await call('pairBridge', { host, scope, allowCheckSecretDeploys });
      setShown({ pairing: made });
      setData(made);
    });
  const makeDeploySecret = (id: string) =>
    void run(async () => {
      const made = await call('issueDeploySecret', { id });
      setShown({ deploy: made });
      setData(made);
    });
  const remove = (id: string) =>
    void run(async () => {
      setShown({});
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
      <About />
      <Pairings
        view={data}
        busy={busy}
        onRenew={(each) => pair(each.host, each.scope)}
        onRemove={remove}
        onPublic={setPublic}
        onDeploySecret={makeDeploySecret}
      />
      {shown.pairing ? <Pasted pairing={shown.pairing} /> : null}
      {shown.deploy ? <PastedDeploy pairing={shown.deploy} /> : null}
      <Problem message={failed} />
      {data.canEdit ? (
        <PairForm busy={busy} onPair={pair} />
      ) : (
        <Quiet>Only a Jira admin can pair the pull request check.</Quiet>
      )}
    </Group>
  );
};
