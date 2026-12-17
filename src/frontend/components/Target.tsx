/**
 * Weeks open against the target from Atlassian's incident handbook (4 or 8 weeks for
 * priority actions). It says how late a promise is; it never changes a rank.
 */
import React from 'react';
import { Inline, Lozenge, ProgressBar, Stack, Text, Tooltip } from '@forge/react';
import { lateness, lateBy, plural, targetBarLabel, targetTone } from '../../shared/format';
import type { TargetStatus } from '../../shared/views/pressure';
import { Quiet } from './basics';

/** "Week 3 of 4" within the target; "4 weeks past its 8-week target" once late. */
export const targetLabel = (target: TargetStatus): string => lateness(target);

const TIP =
  'The target comes from Atlassian’s incident handbook: priority actions have an SLO of 4 or 8 weeks. A Jira admin can change it under Settings.';

/**
 * A lozenge: calm while within the target, plain red once past it, and grey once past it below
 * the top three of a ranking (`rank`). `short` is for a table column, where a lozenge cannot
 * wrap: "3 years late", with the target in the tooltip.
 */
export const TargetMark = ({
  target,
  short,
  rank,
}: {
  target: TargetStatus;
  short?: boolean;
  rank?: number;
}) => (
  <Tooltip content={short && target.past ? `${targetLabel(target)}. ${TIP}` : TIP}>
    <Lozenge appearance={targetTone(target, rank)}>
      {short && target.past ? lateBy(target) : targetLabel(target)}
    </Lozenge>
  </Tooltip>
);

/** The longer form, for the follow-up's own panel: a bar and one line. */
export const TargetBar = ({ target }: { target: TargetStatus }) => {
  const share = Math.min(1, (target.week - 1) / Math.max(1, target.weeks));
  return (
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="center">
        <TargetMark target={target} short />
        {/* "Week 3 of 4" needs a line to say what it means; a late lozenge says it itself. */}
        {target.past ? null : (
          <Quiet>{`Within the target of ${plural(target.weeks, 'week')}.`}</Quiet>
        )}
      </Inline>
      {/* The bar's value, in words: a full bar alone does not say how far past it is. */}
      <Text size="small">{targetBarLabel(target)}</Text>
      <ProgressBar
        ariaLabel="Weeks open against the target"
        value={share}
        appearance={target.past ? 'default' : 'success'}
      />
    </Stack>
  );
};
