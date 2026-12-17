/**
 * A follow-up that healed on a deployment, then left Done, then came back: the old deployment
 * shipped the work as it was, so the follow-up waits for a new one.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkItemRow } from '../../src/backend/store/rows';
import type { EffectiveSettings } from '../../src/shared/settings';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

const db = vi.hoisted(() => ({
  stored: undefined as Record<string, unknown> | undefined,
  evidence: [] as unknown[],
}));

vi.mock('../../src/backend/store/db', () => ({
  createMapper: () => (row: unknown) => row,
  placeholders: (count: number) => Array(count).fill('?').join(', '),
  newId: () => 'id',
  nowIso: () => '2026-12-16T00:00:00.000Z',
  insert: async (_table: string, row: Record<string, unknown>) => {
    if (db.stored) return false;
    db.stored = { ...row };
    return true;
  },
  update: async (_table: string, changes: Record<string, unknown>) => {
    Object.assign(db.stored ?? {}, changes);
    return 1;
  },
  execute: async (query: string, params: unknown[]) => {
    if (!query.includes('SET reopened_at') || db.stored?.statusCategory !== 'done') return 0;
    db.stored.reopenedAt = params[0];
    return 1;
  },
  select: async (_mapper: unknown, query: string) => {
    if (query.includes('FROM work_role'))
      return [{ soreSpotId: 's1', workItemId: 'w1', role: 'follow_up', codeStatement: 'unknown' }];
    if (query.includes('FROM work_item')) return db.stored ? [db.stored] : [];
    if (query.includes('deployment_evidence')) return db.evidence;
    return [];
  },
  selectOne: async () => undefined,
}));
vi.mock('../../src/backend/jira/recordReader', () => ({
  readRecords: async () => [],
  readRecord: async () => undefined,
  toWorkItemRow: () => undefined,
}));
vi.mock('../../src/backend/services/deploymentChanges', () => ({
  noteChangeRecords: async () => undefined,
}));

const { saveWorkItem } = await import('../../src/backend/store/catalogue/workItems');
const { loadFollowUps } = await import('../../src/backend/services/followUps');

const item = (change: Partial<WorkItemRow>): WorkItemRow => ({
  id: 'w1',
  itemKey: 'OPS-1',
  title: 'Stop double billing',
  projectKey: 'OPS',
  statusName: 'Done',
  statusCategory: 'done',
  declined: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  doneAt: '2026-03-01T00:00:00.000Z',
  world: 'real',
  refreshedAt: '2026-03-01T00:00:00.000Z',
  ...change,
});

const settings = {
  ...DEFAULT_SETTINGS,
  site: { hasCodeHost: true, hasDeploymentInfo: true, installedAt: '2026-01-01T00:00:00Z' },
} as unknown as EffectiveSettings;

const verdict = async () => (await loadFollowUps([{ id: 's1' }], settings))[0]?.evaluation;

beforeEach(() => {
  db.stored = undefined;
  db.evidence = [
    { workItemId: 'w1', kind: 'E6', state: 'successful', at: '2026-03-02T00:00:00.000Z' },
  ];
});

describe('a reopened follow-up', () => {
  it('counts on its deployment before it is ever reopened', async () => {
    await saveWorkItem(item({}));
    expect((await verdict())?.verdict).toBe('deployed');
  });

  it('keeps the time it left Done, and waits for a new deployment when done again', async () => {
    await saveWorkItem(item({}));
    const reopenedAt = '2026-04-01T00:00:00.000Z';
    await saveWorkItem(
      item({
        statusName: 'In Progress',
        statusCategory: 'in_progress',
        doneAt: undefined,
        refreshedAt: reopenedAt,
      }),
    );
    expect(db.stored?.reopenedAt).toBe(reopenedAt);
    await saveWorkItem(
      item({ doneAt: '2026-05-01T00:00:00.000Z', refreshedAt: '2026-05-01T00:00:00.000Z' }),
    );
    expect(db.stored?.reopenedAt).toBe(reopenedAt);
    expect(await verdict()).toMatchObject({ verdict: 'awaiting_deployment', counts: false });
    db.evidence = [
      { workItemId: 'w1', kind: 'E6', state: 'successful', at: '2026-05-02T00:00:00.000Z' },
    ];
    expect((await verdict())?.verdict).toBe('deployed');
  });

  it('a refresh that finds it still open does not move the time', async () => {
    await saveWorkItem(item({ statusCategory: 'in_progress', doneAt: undefined }));
    await saveWorkItem(
      item({
        statusCategory: 'in_progress',
        doneAt: undefined,
        refreshedAt: '2026-06-01T00:00:00.000Z',
      }),
    );
    expect(db.stored?.reopenedAt).toBeUndefined();
  });
});
