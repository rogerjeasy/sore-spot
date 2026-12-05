/** A person's answer, given on the pull request: one of three, with one line saying why. */
import React, { useState } from 'react';
import { LoadingButton, RadioGroup, Stack, Textfield } from '@forge/react';
import type { AnswerKind } from '../../../../src/shared/domain';

const OPTIONS: Array<{ label: string; value: AnswerKind }> = [
  {
    label: 'Not affected: this change does not touch what the incident broke',
    value: 'not_affected',
  },
  { label: 'Plan changed: the change now avoids it', value: 'plan_changed' },
  { label: 'Waiting: this change waits for the follow-up to ship', value: 'waiting' },
];

interface Props {
  soreSpotId: string;
  busy: boolean;
  onAnswer: (answer: AnswerKind, reason: string) => void;
}

export const Answer = ({ soreSpotId, busy, onAnswer }: Props) => {
  const [answer, setAnswer] = useState<AnswerKind>();
  // Uncontrolled: a controlled field drops keystrokes when typing fast.
  const [reason, setReason] = useState('');
  return (
    <Stack space="space.100">
      <RadioGroup
        name={`answer-${soreSpotId}`}
        options={OPTIONS}
        onChange={(event) => setAnswer(event.target.value as AnswerKind)}
      />
      <Textfield
        name={`reason-${soreSpotId}`}
        placeholder="One line saying why"
        defaultValue=""
        onChange={(event) => setReason(event.target.value)}
      />
      <LoadingButton
        appearance="primary"
        isLoading={busy}
        isDisabled={!answer || !reason.trim()}
        onClick={() => answer && onAnswer(answer, reason.trim())}
      >
        Record the answer
      </LoadingButton>
    </Stack>
  );
};
