/** Pairing Sore Spot for Bitbucket with Sore Spot in Jira: an address and a secret, pasted. */
import React, { useState } from 'react';
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  LoadingButton,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
} from '@forge/react';
import type { PairingView } from '../../shared/api';
import { WORDS } from '../../shared/words';
import { call } from '../call';
import { useCall } from '../useCall';

const readPairing = () => call('getPairing');

const statusLine = (view: PairingView): string =>
  view.paired
    ? `Paired with ${view.host ?? 'Sore Spot'} on ${new Date(view.savedAt ?? '').toLocaleDateString()}.`
    : 'Not paired. Every pull request passes, and says that nothing was checked.';

const Steps = () => (
  <Stack space="space.050">
    <Text>
      1. In Jira, open Apps, Sore Spot, Settings. Under “Pair a code host”, choose Bitbucket
      workspace, name this workspace, and pair.
    </Text>
    <Text>
      2. Paste the address and the secret it shows below, and pair. The secret is good for this
      workspace only.
    </Text>
    <Text>
      3. In each repository, open Repository settings, Custom merge checks, and add “Sore Spot”. A
      required check holds merges while an answer is needed; Bitbucket offers required checks on its
      Premium plan. Otherwise the check still shows its result on each pull request.
    </Text>
  </Stack>
);

interface FormProps {
  busy: boolean;
  onPair: (url: string, secret: string) => void;
}

const PairForm = ({ busy, onPair }: FormProps) => {
  // Uncontrolled fields: what is typed is kept here, and never sent until "Pair".
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  return (
    <Stack space="space.100">
      <Textfield
        name="url"
        placeholder="Sore Spot's address"
        defaultValue=""
        onChange={(event) => setUrl(event.target.value)}
      />
      <Textfield
        name="secret"
        type="password"
        placeholder="The secret"
        defaultValue=""
        onChange={(event) => setSecret(event.target.value)}
      />
      <Inline>
        <LoadingButton
          appearance="primary"
          isLoading={busy}
          isDisabled={!url.trim() || !secret.trim()}
          onClick={() => onPair(url, secret)}
        >
          Pair
        </LoadingButton>
      </Inline>
    </Stack>
  );
};

const App = () => {
  const { data, error, busy, run } = useCall(readPairing);
  if (!data && busy) return <Spinner label="Reading the pairing" />;
  const pair = (url: string, secret: string) =>
    void run(() => call('savePairing', { url, secret }));
  const unpair = () => void run(() => call('removePairing'));
  return (
    <Stack space="space.200">
      <Heading size="medium">Sore Spot for Bitbucket</Heading>
      <Text>
        Checks each pull request against Sore Spot in Jira, and holds the merge while a sore spot
        asks the change for an answer.
      </Text>
      {data ? <Text weight="semibold">{statusLine(data)}</Text> : null}
      {error ? <SectionMessage appearance="error">{error}</SectionMessage> : null}
      <Steps />
      {data && !data.canEdit ? <Text>{WORDS.adminOnly}</Text> : null}
      {data?.canEdit ? <PairForm busy={busy} onPair={pair} /> : null}
      {data?.canEdit && data.paired ? (
        <Inline>
          <Button appearance="subtle" isDisabled={busy} onClick={unpair}>
            Unpair
          </Button>
        </Inline>
      ) : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
