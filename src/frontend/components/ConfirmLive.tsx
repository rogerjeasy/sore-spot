/**
 * Evidence E4: the last resort, offered only where no deployment record can be written or
 * read. A named person says the follow-up is live, and how they know. Every screen then
 * says "confirmed live by", never "deployed".
 */
import React, { useState } from 'react';
import { Inline, LoadingButton, Stack, Text } from '@forge/react';
import type { PressurePanel } from '../../shared/views/pressure';
import { call } from '../api';
import { useRun } from '../hooks/useRun';
import { Notice, Problem, Quiet } from './basics';
import { TextInput } from './Choice';

interface Props {
  panel: PressurePanel;
  onChanged: () => void;
}

export const ConfirmLive = ({ panel, onChanged }: Props) => {
  const { busy, error, run } = useRun();
  const [how, setHow] = useState('');
  const [said, setSaid] = useState<string>();
  // Once confirmed, only what was said stays: the form would offer the same step again.
  if (said)
    return (
      <Notice>
        <Text>{said}</Text>
      </Notice>
    );
  if (!panel.deployment.canConfirm) return null;
  const confirm = async () => {
    const done = await run(async () => {
      const result = await call('confirmLive', { followUpId: panel.followUp.id, how });
      setSaid(result.message);
    });
    if (done) onChanged();
  };
  return (
    <Stack space="space.100">
      <Quiet>
        No deployment record can be written or read for this follow-up here. As a last resort, you
        can confirm it is live yourself. The history will say it was confirmed by you, not deployed.
      </Quiet>
      <TextInput
        id={`confirm-how-${panel.followUp.id}`}
        label="How you know it is live"
        value=""
        onChange={setHow}
      />
      <Inline>
        <LoadingButton isLoading={busy} isDisabled={!how.trim()} onClick={() => void confirm()}>
          Confirm it is live
        </LoadingButton>
      </Inline>
      <Problem message={error} />
    </Stack>
  );
};
