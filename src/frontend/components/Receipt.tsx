/**
 * The healing receipt: what one sore spot cost while it was open, how long the promise took
 * against the target, and whether the cure held. Every line is a count from the records.
 */
import React from 'react';
import { Box, Heading, Inline, Lozenge, Stack, Text } from '@forge/react';
import { days, formatDate, plural, times } from '../../shared/format';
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
  return <Lozenge>Healed recently: too soon to say it held</Lozenge>;
};

export const TargetVerdict = ({ receipt }: { receipt: HealingReceipt }) => (
  <Lozenge appearance={receipt.withinTarget ? 'success' : 'removed'}>
    {receipt.withinTarget
      ? `Within the ${receipt.targetWeeks}-week target`
      : `${days(receipt.tookDays - receipt.targetWeeks * 7)} past the ${receipt.targetWeeks}-week target`}
  </Lozenge>
);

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

const ReinjuredLine = ({ receipt }: { receipt: HealingReceipt }) =>
  receipt.reinjured ? <Text>{reinjuredSentence(receipt.reinjured)}</Text> : null;

/** The full receipt, on a healed sore spot's review and in the board's history. */
export const Receipt = ({ receipt }: { receipt: HealingReceipt }) => (
  <Box xcss={surface}>
    <Stack space="space.150">
      <Inline spread="space-between" alignBlock="center" shouldWrap>
        <Heading size="xsmall" as="h3">
          The healing receipt
        </Heading>
        <Inline space="space.075" shouldWrap>
          <TargetVerdict receipt={receipt} />
          <HeldMark receipt={receipt} />
        </Inline>
      </Inline>
      <Stack space="space.075">
        <Line
          label="The promise took"
          value={`${days(receipt.tookDays)}: ${formatDate(receipt.occurredAt)} to ${formatDate(receipt.healedAt)}`}
        />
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
        a Jira admin changed it under Rules.
      </Quiet>
    </Stack>
  </Box>
);
