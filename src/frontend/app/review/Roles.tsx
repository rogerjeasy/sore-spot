import React from 'react';
import { Box, Inline, Lozenge, Stack, Text } from '@forge/react';
import type { CodeStatement, WorkRoleKind } from '../../../shared/domain';
import type { ReviewRole, RoleInput } from '../../../shared/views/review';
import { Quiet, WorkItemLink } from '../../components/basics';
import type { Option } from '../../components/Choice';
import { Choice } from '../../components/Choice';
import { grow } from '../../components/styles';

const ROLES: ReadonlyArray<Option<WorkRoleKind>> = [
  { label: 'A follow-up', value: 'follow_up' },
  { label: 'The fix', value: 'fix' },
  { label: 'Cleanup, after it heals', value: 'cleanup' },
  { label: 'The proof: a test or check that shows the cure works', value: 'proof' },
  { label: 'Not part of this', value: 'other' },
];

const CODE: ReadonlyArray<Option<CodeStatement>> = [
  { label: 'Not said: taken to have code', value: 'unknown' },
  { label: 'Has code: counts when deployed', value: 'has_code' },
  { label: 'No code, such as a runbook: counts when done', value: 'no_code' },
];

interface RowProps {
  role: ReviewRole;
  draft: RoleInput;
  isDisabled: boolean;
  onChange: (changes: Partial<RoleInput>) => void;
}

const RoleRow = ({ role, draft, isDisabled, onChange }: RowProps) => (
  <Stack space="space.075">
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <WorkItemLink item={role.workItem} withTitle />
      <Lozenge>{role.statusName}</Lozenge>
      {role.proposed ? <Lozenge appearance="new">Proposed from the records</Lozenge> : null}
    </Inline>
    <Inline space="space.150" shouldWrap rowSpace="space.100" alignBlock="start">
      <Box xcss={grow}>
        <Choice
          id={`role-${role.workItem.id}`}
          options={ROLES}
          value={draft.role}
          isDisabled={isDisabled}
          onChange={(value) => onChange({ role: value })}
        />
      </Box>
      {draft.role === 'follow_up' ? (
        <Box xcss={grow}>
          <Choice
            id={`code-${role.workItem.id}`}
            options={CODE}
            value={draft.codeStatement}
            isDisabled={isDisabled}
            onChange={(value) => onChange({ codeStatement: value })}
          />
        </Box>
      ) : null}
    </Inline>
    {draft.role === 'follow_up' && role.verdict ? <Quiet>{`Now: ${role.verdict}.`}</Quiet> : null}
  </Stack>
);

interface Props {
  roles: ReviewRole[];
  draft: RoleInput[];
  isDisabled: boolean;
  onChange: (index: number, changes: Partial<RoleInput>) => void;
}

/** The owner confirms which linked work items are the fix and which are follow-ups. */
export const Roles = ({ roles, draft, isDisabled, onChange }: Props) => {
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
