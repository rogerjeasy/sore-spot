/** Sore Spot's cached copies of Jira work items, and what each is to a sore spot. */
import type { CodeStatement, World } from '../../../shared/domain';
import {
  createMapper,
  execute,
  insert,
  newId,
  nowIso,
  placeholders,
  select,
  selectOne,
  update,
} from '../db';
import type { WorkItemRow, WorkRoleRow } from '../rows';

const toItem = createMapper<WorkItemRow>({ booleans: ['declined', 'hasCommits'] });
const toRole = createMapper<WorkRoleRow>();

/** Fields that follow Jira. "createdAt" and "world" are set once and never refreshed. */
const REFRESHED = [
  'itemKey',
  'title',
  'projectKey',
  'issueType',
  'statusName',
  'statusCategory',
  'declined',
  'priorityName',
  'assigneeAccountId',
  'assigneeName',
  'doneAt',
  'refreshedAt',
] as const satisfies ReadonlyArray<keyof WorkItemRow>;

/**
 * A work item that was done and is not any more has been reopened: the time is kept, in the
 * same statement that sees it, before the status itself is overwritten. Every save passes here,
 * so no reader of Jira can miss it.
 */
const noteReopening = (item: WorkItemRow): Promise<number> =>
  execute("UPDATE work_item SET reopened_at = ? WHERE id = ? AND status_category = 'done'", [
    item.refreshedAt,
    item.id,
  ]);

export async function saveWorkItem(item: WorkItemRow): Promise<void> {
  const created = await insert('work_item', { ...item }, { ignoreDuplicate: true });
  if (created) return;
  if (item.statusCategory !== 'done') await noteReopening(item);
  const changes = Object.fromEntries(REFRESHED.map((name) => [name, item[name] ?? null]));
  await update('work_item', changes, { id: item.id });
}

/**
 * A merged change named this work item at this time, for this one sore spot. Only ever moves
 * the time forward.
 */
export const noteCodeChange = (soreSpotId: string, workItemId: string, at: string) =>
  execute(
    'UPDATE work_role SET code_changed_at = ? WHERE sore_spot_id = ? AND work_item_id = ? AND (code_changed_at IS NULL OR code_changed_at < ?)',
    [at, soreSpotId, workItemId, at],
  );

export async function findWorkItems(ids: readonly string[]): Promise<WorkItemRow[]> {
  if (ids.length === 0) return [];
  return select(toItem, `SELECT * FROM work_item WHERE id IN (${placeholders(ids.length)})`, [
    ...ids,
  ]);
}

export const findWorkItem = (id: string): Promise<WorkItemRow | undefined> =>
  selectOne(toItem, 'SELECT * FROM work_item WHERE id = ?', [id]);

export const findWorkItemByKey = (key: string): Promise<WorkItemRow | undefined> =>
  selectOne(toItem, 'SELECT * FROM work_item WHERE item_key = ?', [key.toUpperCase()]);

export const removeWorkItemsOfWorld = (world: World): Promise<number> =>
  execute('DELETE FROM work_item WHERE world = ?', [world]);

export type NewRole = Pick<WorkRoleRow, 'soreSpotId' | 'workItemId' | 'role'> &
  Partial<Pick<WorkRoleRow, 'codeStatement' | 'status'>>;

/** Proposes what a linked work item is to a sore spot. An existing role is left alone. */
export const proposeRole = (role: NewRole): Promise<boolean> =>
  insert(
    'work_role',
    { codeStatement: 'unknown', status: 'proposed', ...role, id: newId(), createdAt: nowIso() },
    { ignoreDuplicate: true },
  );

export interface RoleChange {
  role: WorkRoleRow['role'];
  codeStatement: CodeStatement;
}

export const setRole = (
  soreSpotId: string,
  workItemId: string,
  change: RoleChange,
): Promise<number> =>
  update('work_role', { ...change, status: 'approved' }, { soreSpotId, workItemId });

export const listRoles = (soreSpotId: string): Promise<WorkRoleRow[]> =>
  select(toRole, 'SELECT * FROM work_role WHERE sore_spot_id = ? ORDER BY created_at', [
    soreSpotId,
  ]);

export async function listRolesOf(soreSpotIds: readonly string[]): Promise<WorkRoleRow[]> {
  if (soreSpotIds.length === 0) return [];
  const query = `SELECT * FROM work_role WHERE sore_spot_id IN (${placeholders(soreSpotIds.length)})`;
  return select(toRole, query, [...soreSpotIds]);
}

/** Every role a work item plays, across sore spots. Two incidents may share a follow-up. */
export async function listRolesOfWorkItems(workItemIds: readonly string[]): Promise<WorkRoleRow[]> {
  if (workItemIds.length === 0) return [];
  const query = `SELECT * FROM work_role WHERE work_item_id IN (${placeholders(workItemIds.length)})`;
  return select(toRole, query, [...workItemIds]);
}

/** Every follow-up role on the site: the list the board and the pulse start from. */
export const listFollowUpRoles = (): Promise<WorkRoleRow[]> =>
  select(toRole, "SELECT * FROM work_role WHERE role IN ('follow_up', 'possible')");
