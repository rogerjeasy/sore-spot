import React from 'react';
import { Box, Inline, Lozenge, Stack, Text } from '@forge/react';
import type { CodeStatement, WorkRoleKind } from '../../../shared/domain';
import type { ReviewRole, RoleInput } from '../../../shared/views/review';
import { Quiet, WorkItemLink } from '../../components/basics';
import type { Option } from '../../components/Choice';
import { Choice } from '../../components/Choice';
import { grow, roleChoice } from '../../components/styles';

const ALL_ROLES: ReadonlyArray<Option<WorkRoleKind>> = [
  { label: 'A follow-up', value: 'follow_up' },
  { label: 'The fix', value: 'fix' },
  { label: 'Cleanup, after it heals', value: 'cleanup' },
  { label: 'Proof test: a test or check that shows the fix works', value: 'proof' },
  { label: 'Not part of this', value: 'other' },
];

const CODE: ReadonlyArray<Option<CodeStatement>> = [
  { label: 'Not said: taken to have code', value: 'unknown' },
  { label: 'Has code: counts when deployed', value: 'has_code' },
  { label: 'No code, such as a runbook: counts when done', value: 'no_code' },
];

/** The proof is an extra: offered when the extras are on, or kept when already chosen. */
const rolesFor = (extras: boolean, current: WorkRoleKind): ReadonlyArray<Option<WorkRoleKind>> =>
  extras || current === 'proof' ? ALL_ROLES : ALL_ROLES.filter((role) => role.value !== 'proof');

interface RowProps {
  extras: boolean;
  role: ReviewRole;
  draft: RoleInput;
  isDisabled: boolean;
  onChange: (changes: Partial<RoleInput>) => void;
}

/** The choice first, at one width, so a list of linked items reads as one column. */
const RoleRow = ({ extras, role, draft, isDisabled, onChange }: RowProps) => (
  <Stack space="space.075">
    <Inline space="space.150" alignBlock="center">
      <Box xcss={roleChoice}>
        <Choice
          id={`role-${role.workItem.id}`}
          options={rolesFor(extras, draft.role)}
          value={draft.role}
          isDisabled={isDisabled}
          onChange={(value) => onChange({ role: value })}
        />
      </Box>
      <Box xcss={grow}>
        <Inline space="space.100" alignBlock="baseline" shouldWrap>
          <WorkItemLink item={role.workItem} withTitle />
          <Lozenge>{role.statusName}</Lozenge>
          {role.proposed ? <Lozenge appearance="new">Proposed from the records</Lozenge> : null}
        </Inline>
      </Box>
    </Inline>
    {draft.role === 'follow_up' ? (
      <Inline space="space.150" alignBlock="center">
        <Box xcss={roleChoice}>
          <Choice
            id={`code-${role.workItem.id}`}
            options={CODE}
            value={draft.codeStatement}
            isDisabled={isDisabled}
            onChange={(value) => onChange({ codeStatement: value })}
          />
        </Box>
        {role.verdict ? <Quiet>{`Now: ${role.verdict}.`}</Quiet> : null}
      </Inline>
    ) : null}
  </Stack>
);

interface Props {
  extras: boolean;
  roles: ReviewRole[];
  draft: RoleInput[];
  isDisabled: boolean;
  onChange: (index: number, changes: Partial<RoleInput>) => void;
}

/** The owner confirms which linked work items are the fix and which are follow-ups. */
export const Roles = ({ extras, roles, draft, isDisabled, onChange }: Props) => {
  if (roles.length === 0) {
    return (
      <Text>
        No work item is linked to this incident. Link the follow-up work to the incident in Jira,
        and it appears here. A sore spot with no follow-up heals as soon as it is approved.
      </Text>
    );
  }
  return (
    <Stack space="space.200">
      {roles.map((role, index) => {
        const input = draft[index];
        return input ? (
          <RoleRow
            key={role.workItem.id}
            extras={extras}
            role={role}
            draft={input}
            isDisabled={isDisabled}
            onChange={(changes) => onChange(index, changes)}
          />
        ) : null;
      })}
    </Stack>
  );
};
