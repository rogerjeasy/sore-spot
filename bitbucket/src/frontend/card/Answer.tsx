/**
 * A person's answer, given on the pull request: one of three, with one line saying why. On the
 * follow-up's own pull request, "the follow-up's fix" comes first, and needs no line.
 */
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

/** The quick answer needs no words: this line is recorded when none is typed. */
const QUICK_LINE: Partial<Record<AnswerKind, string>> = {
  follow_up_fix: 'This is the follow-up’s fix.',
};

const CURE_OPTIONS: Array<{ label: string; value: AnswerKind }> = [
  { label: 'The follow-up’s fix: this change is the fix itself', value: 'follow_up_fix' },
  ...OPTIONS.filter((option) => option.value !== 'waiting'),
];

interface Props {
  soreSpotId: string;
  /** The pull request is this sore spot's own follow-up. */
  cure: boolean;
  busy: boolean;
  onAnswer: (answer: AnswerKind, reason: string) => void;
}

export const Answer = ({ soreSpotId, cure, busy, onAnswer }: Props) => {
  const [answer, setAnswer] = useState<AnswerKind>();
  // Uncontrolled: a controlled field drops keystrokes when typing fast.
  const [reason, setReason] = useState('');
  return (
    <Stack space="space.100">
      <RadioGroup
        name={`answer-${soreSpotId}`}
        options={cure ? CURE_OPTIONS : OPTIONS}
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
        isDisabled={!answer || (!reason.trim() && answer !== 'follow_up_fix')}
        onClick={() => answer && onAnswer(answer, reason.trim() || QUICK_LINE[answer] || '')}
      >
        Record the answer
      </LoadingButton>
    </Stack>
  );
};
