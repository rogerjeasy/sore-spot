/** The rows behind a number show only what the viewer may open in Jira. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const jira = vi.hoisted(() => ({ visible: new Set<string>(), searches: [] as string[] }));

vi.mock('../../src/backend/jira/issues', () => ({
  searchIssues: async (jql: string, options: { as: string }) => {
    jira.searches.push(`${options.as}: ${jql}`);
    const ids = /id in \(([^)]*)\)/.exec(jql)?.[1]?.split(', ') ?? [];
    return ids.filter((id) => jira.visible.has(id)).map((id) => ({ id }));
  },
}));
const soreSpots = [
  { id: 's1', incidentId: '1', incidentKey: 'INC-1' },
  { id: 's2', incidentId: '2', incidentKey: 'INC-2' },
];
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async () => soreSpots,
  findSoreSpots: async () => soreSpots,
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => [{ soreSpotId: 's1' }, { soreSpotId: 's2' }],
}));
const touch = (id: string, soreSpotId: string, workItemId?: string) => ({
  id,
  soreSpotId,
  changeKey: workItemId ?? id,
  workItemId,
  workItemKey: workItemId ? `APP-${workItemId}` : undefined,
  workItemTitle: 'a change',
  actorKind: 'person',
  place: 'billing/charge.py',
  at: new Date().toISOString(),
});
vi.mock('../../src/backend/store/ledger/touches', () => ({
  touchesSince: async () => [
    touch('t1', 's1', '101'),
    touch('t2', 's2', '102'),
    touch('t3', 's1', '103'),
    touch('t4', 's1'),
  ],
}));
vi.mock('../../src/backend/sample/status', () => ({ replayDatesFor: async () => undefined }));
vi.mock('../../src/backend/store/ledger/answers', () => ({ currentAnswers: async () => [] }));
vi.mock('../../src/backend/services/answerViews', () => ({ toAnswerViews: async () => new Map() }));

const { readNumberRows } = await import('../../src/backend/services/numberRows');

beforeEach(() => {
  jira.visible = new Set();
  jira.searches = [];
});

const idsOf = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

describe('readNumberRows: the viewer filter', () => {
  it('leaves out rows on incidents the viewer may not open, and changes they may not see', async () => {
    jira.visible = new Set(['1', '101', '102']);
    const result = await readNumberRows({ kind: 'run_into', world: 'real' });
    // t2 is on INC-2, which the viewer may not open; t3's change is hidden from them.
    expect(idsOf(result.rows)).toEqual(['t1', 't4']);
    expect(jira.searches.every((search) => search.startsWith('user: '))).toBe(true);
  });

  it('shows nothing when the viewer may open no incident', async () => {
    jira.visible = new Set(['101', '102', '103']);
    const result = await readNumberRows({ kind: 'run_into', world: 'real' });
    expect(result.rows).toEqual([]);
  });

  it('shows nothing of a follow-up the viewer may not open', async () => {
    jira.visible = new Set(['1', '2', '101', '102', '103']);
    const hidden = await readNumberRows({ kind: 'run_into', world: 'real', followUpId: '900' });
    expect(hidden.rows).toEqual([]);
    jira.visible.add('900');
    const shown = await readNumberRows({ kind: 'run_into', world: 'real', followUpId: '900' });
    expect(idsOf(shown.rows)).toEqual(['t1', 't2', 't3', 't4']);
  });
});
