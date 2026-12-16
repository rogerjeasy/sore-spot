/**
 * The two decisions beyond approval (architecture, section 7.1): accepting the risk of a
 * follow-up closed without being done, until a review date; and retiring a sore spot whose
 * code is gone. Each is kept with the name of the person who made it, and its reason.
 */
import React, { useState } from 'react';
import {
  Button,
  DatePicker,
  Inline,
  Label,
  LoadingButton,
  SectionMessage,
  Stack,
  Text,
} from '@forge/react';
import { DAY_MS } from '../../../shared/domain';
import { formatDate, personName } from '../../../shared/format';
import type { DecidedView, ReviewView } from '../../../shared/views/review';
import { call } from '../../api';
import { Notice, Problem, Quiet, WorkItemLink } from '../../components/basics';
import { TextInput } from '../../components/Choice';
import { useRun } from '../../hooks/useRun';

const isoDay = (offsetDays: number): string =>
  new Date(Date.now() + offsetDays * DAY_MS).toISOString().slice(0, 10);

/** What was decided, by whom, and why: shown on an accepted or retired sore spot. */
const DecidedNote = ({ decided }: { decided: DecidedView }) => (
  <SectionMessage
    appearance="information"
    title={
      decided.state === 'accepted'
        ? `Risk accepted until ${formatDate(decided.until ?? '')}`
        : 'Retired: the code it named is gone or rewritten'
    }
  >
    <Stack space="space.075">
      <Text>{`“${decided.reason}” — ${personName(decided.by)}`}</Text>
      {(decided.followUps ?? []).map((item) => (
        <Inline key={item.id} space="space.050" alignBlock="baseline">
          <Quiet>Closed without being done:</Quiet>
          <WorkItemLink item={item} withTitle />
        </Inline>
      ))}
      {decided.state === 'accepted' ? (
        <Quiet>
          Until then the card asks for nothing. On that date the sore spot opens again by itself,
          unless the work is done and shipped first.
        </Quiet>
      ) : null}
    </Stack>
  </SectionMessage>
);

interface FormProps {
  view: ReviewView;
  onDecided: (message: string) => void;
}

function useDecision(onDecided: (message: string) => void) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useRun();
  const decide = (action: () => Promise<{ message: string }>) =>
    void run(async () => onDecided((await action()).message));
  return { reason, setReason, busy, error, decide };
}

const AcceptForm = ({ view, onDecided }: FormProps) => {
  const { reason, setReason, busy, error, decide } = useDecision(onDecided);
  const [until, setUntil] = useState(isoDay(90));
  const accept = () =>
    decide(() => call('acceptRisk', { soreSpotId: view.soreSpotId, until, reason }));
  return (
    <Stack space="space.100">
      <Text weight="semibold">Accept the risk until a date</Text>
      <Quiet>
        A follow-up was closed without being done, so this sore spot can never heal by itself. You
        can accept the risk until a date. The card stops asking until then; on that date it opens
        again.
      </Quiet>
      <Stack space="space.050">
        <Label labelFor="accept-until">Look at it again on</Label>
        <DatePicker
          id="accept-until"
          defaultValue={until}
          minDate={isoDay(1)}
          maxDate={isoDay(365)}
          onChange={(value) => setUntil(value)}
        />
      </Stack>
      <TextInput
        id="accept-reason"
        label="Why the risk is acceptable"
        value=""
        long
        onChange={setReason}
      />
      <Problem message={error} />
      <Inline>
        <LoadingButton isLoading={busy} onClick={accept} isDisabled={!reason.trim()}>
          Accept the risk
        </LoadingButton>
      </Inline>
    </Stack>
  );
};

const RetireForm = ({ view, onDecided }: FormProps) => {
  const { reason, setReason, busy, error, decide } = useDecision(onDecided);
  const [open, setOpen] = useState(false);
  const retire = () =>
    decide(() => call('retireSoreSpot', { soreSpotId: view.soreSpotId, reason }));
  if (!open)
    return (
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Button appearance="subtle" onClick={() => setOpen(true)}>
          The code is gone: retire this sore spot
        </Button>
      </Inline>
    );
  return (
    <Stack space="space.100">
      <Text weight="semibold">Retire this sore spot</Text>
      <Quiet>
        For code that is deleted or rewritten. A retired sore spot is silent for good and stays in
        the history. Work waiting for its follow-ups is told it no longer waits.
      </Quiet>
      <TextInput
        id="retire-reason"
        label="What happened to the code"
        value=""
        long
        onChange={setReason}
      />
      <Problem message={error} />
      <Inline space="space.100">
        <LoadingButton
          appearance="warning"
          isLoading={busy}
          onClick={retire}
          isDisabled={!reason.trim()}
        >
          Retire it
        </LoadingButton>
        <Button appearance="subtle" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </Inline>
    </Stack>
  );
};

const canAccept = (view: ReviewView): boolean =>
  view.state === 'open' && view.roles.some((role) => role.role === 'follow_up' && role.declined);

const canRetire = (view: ReviewView): boolean =>
  view.state === 'open' || view.state === 'proposed' || view.state === 'accepted';

interface Props {
  view: ReviewView;
  onChanged: () => void;
}

/** Shown under the review: what was decided, or the decisions the viewer may make. */
export const Decisions = ({ view, onChanged }: Props) => {
  const [said, setSaid] = useState<string>();
  const decided = (message: string) => {
    setSaid(message);
    onChanged();
  };
  const offers = view.extras && view.canDecide && !view.decided;
  return (
    <Stack space="space.200">
      {view.decided ? <DecidedNote decided={view.decided} /> : null}
      {said ? (
        <Notice>
          <Text>{said}</Text>
        </Notice>
      ) : null}
      {offers && canAccept(view) ? <AcceptForm view={view} onDecided={decided} /> : null}
      {view.extras && view.canDecide && canRetire(view) && view.state !== 'retired' ? (
        <RetireForm view={view} onDecided={decided} />
      ) : null}
    </Stack>
  );
};
