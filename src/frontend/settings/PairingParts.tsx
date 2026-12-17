/** One pairing's row on the Settings page, and the secrets shown once when they are made. */
import React from 'react';
import { CodeBlock, LoadingButton, SectionMessage, Stack, Text, Inline } from '@forge/react';
import { deployPastingSteps, pastingSteps } from '../../shared/bridge/pairingWords';
import type { BridgeDeployPairing, BridgePairing } from '../../shared/views/bridge';
import { Quiet, Problem } from '../components/basics';
import { ConfirmButton } from '../components/ConfirmButton';
import { PublicRepository } from './PublicRepository';

/** Shown once: the secret is never read back. */
export const Pasted = ({ pairing }: { pairing: BridgePairing }) => (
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

/** Shown once: the deployment secret is never read back either. */
export const PastedDeploy = ({ pairing }: { pairing: BridgeDeployPairing }) => (
  <SectionMessage
    appearance="warning"
    title="Copy the deployment secret now: it is not shown again"
  >
    <Stack space="space.100">
      {deployPastingSteps(pairing).map((line) => (
        <Text key={line}>{line}</Text>
      ))}
      <Text>The deployment secret:</Text>
      <CodeBlock text={pairing.deploySecret} language="text" showLineNumbers={false} />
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
  /** A GitHub repository's: whether its deployments have a secret of their own. */
  deploy?: { line: string; made: boolean; onMake: () => void; warn?: boolean };
}

export const PairingRow = ({ name, when, canEdit, busy, onRenew, onRemove, ...rest }: RowProps) => (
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
      {rest.deploy?.warn ? <Problem message={rest.deploy.line} /> : null}
      {rest.deploy && !rest.deploy.warn ? <Quiet>{rest.deploy.line}</Quiet> : null}
    </Stack>
    {canEdit && rest.deploy ? (
      <LoadingButton appearance="subtle" isLoading={busy} onClick={rest.deploy.onMake}>
        {rest.deploy.made ? 'New deployment secret' : 'Make a deployment secret'}
      </LoadingButton>
    ) : null}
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
