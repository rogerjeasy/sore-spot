/**
 * The healing receipt: what one sore spot cost while it was open, how long the promise took
 * against the target, and whether the cure held. Every line is a count from the records.
 */
import React from 'react';
import { Box, Heading, Inline, Lozenge, Stack, Text, Tooltip } from '@forge/react';
import { days, formatDate, plural, span, times } from '../../shared/format';
import { LATE } from '../../shared/words';
import type { HealingReceipt, Reinjured } from '../../shared/views/receipt';
import { Quiet } from './basics';
import { receiptLabel, surface } from './styles';

/** The one line a list can show: the verdict on the cure. */
export const HeldMark = ({ receipt }: { receipt: HealingReceipt }) => {
  if (receipt.reinjured)
    return (
      <Lozenge appearance="removed" isBold>
        {`Did not hold · hurt again${receipt.reinjured.incidentKey ? ` by ${receipt.reinjured.incidentKey}` : ''}`}
      </Lozenge>
    );
  if (receipt.heldDays !== undefined)
    return <Lozenge appearance="success">{`Held for ${days(receipt.heldDays)}`}</Lozenge>;
  return <Lozenge>Too soon to tell if it held</Lozenge>;
};

/**
 * Within the target, or how late, in the short form a lozenge never cuts: "3 years late", with
 * the target in the tooltip.
 */
export const TargetVerdict = ({ receipt }: { receipt: HealingReceipt }) => {
  const over = receipt.tookDays - receipt.targetWeeks * 7;
  return receipt.withinTarget ? (
    <Lozenge appearance="success">{`Within the ${receipt.targetWeeks}-week target`}</Lozenge>
  ) : (
    <Tooltip content={`${days(over)} past the ${receipt.targetWeeks}-week target`}>
      <Lozenge appearance="removed">{LATE.late(over < 7 ? days(over) : span(over))}</Lozenge>
    </Tooltip>
  );
};

const Line = ({ label, value }: { label: string; value: string }) => (
  <Inline space="space.100" alignBlock="baseline" shouldWrap>
    <Box xcss={receiptLabel}>
      <Text color="color.text.subtle">{label}</Text>
    </Box>
    <Text weight="medium">{value}</Text>
  </Inline>
);

const reinjuredSentence = ({ incidentKey, occurredAt, daysAfterHealing }: Reinjured): string =>
  incidentKey
    ? `${incidentKey} happened on ${formatDate(occurredAt)}, ${days(daysAfterHealing)} after this sore spot healed, on the same code. The follow-ups that healed it did not hold. ${incidentKey} has a sore spot of its own.`
    : `A later incident, whose story is not shared, hurt the same code ${days(daysAfterHealing)} after this sore spot healed. The follow-ups that healed it did not hold.`;

/**
 * "367 days: 11 February 2019 to 12 February 2020". A replayed incident that healed live says
 * the days only: its two dates are on two clocks.
 */
const openFor = (receipt: HealingReceipt): string =>
  receipt.daysOnly
    ? days(receipt.tookDays)
    : `${days(receipt.tookDays)}: ${formatDate(receipt.occurredAt)} to ${formatDate(receipt.healedAt)}`;

const ReinjuredLine = ({ receipt }: { receipt: HealingReceipt }) =>
  receipt.reinjured ? <Text>{reinjuredSentence(receipt.reinjured)}</Text> : null;

/** The full receipt, on a healed sore spot's review and in the board's history. */
export const Receipt = ({ receipt }: { receipt: HealingReceipt }) => (
  <Box xcss={surface}>
    <Stack space="space.150">
      <Inline spread="space-between" alignBlock="center" shouldWrap>
        <Heading size="xsmall" as="h3">
          What it cost while open
        </Heading>
        <Inline space="space.075" shouldWrap>
          <TargetVerdict receipt={receipt} />
          <HeldMark receipt={receipt} />
        </Inline>
      </Inline>
      <Stack space="space.075">
        <Line label="Open for" value={openFor(receipt)} />
        <Line label="Times hit while open" value={times(receipt.runInto)} />
        <Line
          label="Plans changed after a warning"
          value={plural(receipt.plansChanged, 'change')}
        />
        <Line label="Work told to go ahead" value={plural(receipt.workReleased, 'work item')} />
      </Stack>
      <ReinjuredLine receipt={receipt} />
      <Quiet>
        Counted from Sore Spot’s records. The target comes from Atlassian’s incident handbook unless
        a Jira admin changed it under Settings.
      </Quiet>
    </Stack>
  </Box>
);
