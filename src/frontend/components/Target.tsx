/**
 * Weeks open against the target from Atlassian's incident handbook (4 or 8 weeks for
 * priority actions). It says how late a promise is; it never changes a rank.
 */
import React from 'react';
import { Inline, Lozenge, ProgressBar, Stack, Tooltip } from '@forge/react';
import { lateness, plural, span } from '../../shared/format';
import type { TargetStatus } from '../../shared/views/pressure';
import { Quiet } from './basics';

/** "Week 6 of 4" while that still reads plainly; "5 years past its 4-week target" beyond it. */
export const targetLabel = (target: TargetStatus): string => lateness(target);

const TIP =
  'The target comes from Atlassian’s incident handbook: priority actions have an SLO of 4 or 8 weeks. A Jira admin can change it under Rules.';

/** A lozenge: calm while within the target, plain red once past it. */
export const TargetMark = ({ target }: { target: TargetStatus }) => (
  <Tooltip content={TIP}>
    <Lozenge appearance={target.past ? 'removed' : 'inprogress'}>{targetLabel(target)}</Lozenge>
  </Tooltip>
);

/** The lozenge reads "Week 6 of 4", which needs the line beside it to say what it means. */
const saysWeeksOnly = (target: TargetStatus): boolean => targetLabel(target).startsWith('Week ');

/** The longer form, for the follow-up's own panel: a bar and one line. */
export const TargetBar = ({ target }: { target: TargetStatus }) => {
  const share = Math.min(1, (target.week - 1) / Math.max(1, target.weeks));
  return (
    <Stack space="space.075">
      <Inline space="space.100" alignBlock="center">
        <TargetMark target={target} />
        {/* Once the lozenge itself says how far past the target, the line would repeat it. */}
        {saysWeeksOnly(target) ? (
          <Quiet>
            {target.past
              ? `${target.overDays < 60 ? plural(target.overDays, 'day') : span(target.overDays)} past the target of ${plural(target.weeks, 'week')}.`
              : `Within the target of ${plural(target.weeks, 'week')}.`}
          </Quiet>
        ) : null}
      </Inline>
      <ProgressBar
        ariaLabel="Weeks open against the target"
        value={share}
        appearance={target.past ? 'default' : 'success'}
      />
    </Stack>
  );
};
