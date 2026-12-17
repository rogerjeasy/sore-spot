/**
 * "Assign" beside a ranked follow-up: the lead who reads what to ship next gives it to
 * someone without leaving the page. Jira assigns as the viewer, so its own rule applies.
 */
import React, { useState } from 'react';
import type { UserPickerValue } from '@forge/react';
import { Button, Inline, Stack, Spinner, UserPicker } from '@forge/react';
import { ASSIGN } from '../../../shared/pressureWords';
import { call } from '../../api';
import { Problem, Quiet } from '../../components/basics';
import { useRun } from '../../hooks/useRun';

export const Assign = ({ followUpId }: { followUpId: string }) => {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState<string>();
  const { busy, error, run } = useRun();
  const assign = (user: UserPickerValue | null) => {
    if (!user?.id) return;
    void run(async () => {
      const input = { followUpId, accountId: user.id, name: user.name };
      setSaid((await call('assignFollowUp', input)).message);
      setOpen(false);
    });
  };
  if (said) return <Quiet>{said}</Quiet>;
  if (!open)
    return (
      <Button appearance="subtle" spacing="compact" onClick={() => setOpen(true)}>
        {ASSIGN.button}
      </Button>
    );
  return (
    <Stack space="space.050">
      <UserPicker
        label={ASSIGN.label}
        name={`assign-${followUpId}`}
        placeholder={ASSIGN.placeholder}
        onChange={assign}
      />
      <Inline space="space.100" alignBlock="center">
        {busy ? <Spinner size="small" label="Assigning" /> : null}
        <Button appearance="subtle" spacing="compact" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </Inline>
      <Problem message={error} />
    </Stack>
  );
};
