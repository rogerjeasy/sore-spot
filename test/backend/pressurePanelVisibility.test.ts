/**
 * On a follow-up's own panel, the work waiting for it and the work it told to go ahead are
 * named only when the viewer may open them: opening the follow-up is not enough.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = { visible: new Set<string>(), waiting: [] as object[], released: [] as object[] };

const entry = (kind: 'added' | 'released', workItemId: string) => ({
  id: `w-${workItemId}`,
  workItemId,
  workItemKey: `WMR-${workItemId}`,
  workItemTitle: `Secret work ${workItemId}`,
  followUpId: '6',
  soreSpotId: 's1',
  kind,
  ref: `r-${workItemId}`,
  world: 'real',
  at: '2026-12-17T08:00:00.000Z',
});

vi.mock('../../src/backend/jira/issues', () => ({
  searchIssues: async (jql: string) =>
    [...jql.matchAll(/\d+/g)]
      .map((m) => m[0])
      .filter((id) => state.visible.has(id))
      .map((id) => ({ id })),
  countIssues: async () => 0,
  jqlList: (values: string[]) => values.join(', '),
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => false }));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => [{ soreSpotId: 's1', workItemId: '6' }],
  findWorkItems: async (ids: string[]) =>
    ids.map((id) => ({ id, itemKey: `WMR-${id}`, title: `Item ${id}` })),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async () => [{ id: 's1', incidentId: '1', state: 'healed', world: 'real' }],
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({ listEntriesOf: async () => [] }));
vi.mock('../../src/backend/store/ledger/waiting', () => ({
  listWaitingFor: async () => state.waiting,
  listReleasedBy: async () => state.released,
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => [
    {
      soreSpotId: 's1',
      item: { id: '6' },
      evaluation: { counts: true, verdict: 'deployed', hasCode: true },
    },
  ],
}));
vi.mock('../../src/backend/services/confirmLive', () => ({
  confirmOffered: async () => false,
  searchWithheldFor: async () => undefined,
  withheldLine: () => '',
  searchUndatedFor: async () => false,
  undatedLine: () => '',
}));
vi.mock('../../src/backend/services/demoRecords', () => ({ isOwnDemoRecord: async () => false }));
vi.mock('../../src/backend/services/pressure', () => ({
  loadPressure: async () => ({ rows: [] }),
  targetOf: () => 28,
}));
vi.mock('../../src/backend/services/linkedNoise', () => ({
  splitNoise: () => ({ ranked: [], linked: [] }),
}));
vi.mock('../../src/backend/services/readers', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readableIds: async () => new Set<string>(),
}));
vi.mock('../../src/backend/services/stopgaps', () => ({ readableStopgapNotes: async () => [] }));
vi.mock('../../src/backend/services/board', () => ({
  toWaitingItems: async (entries: Array<{ workItemKey: string }>) =>
    entries.map((e) => ({ key: e.workItemKey })),
}));

const { readPressurePanel } = await import('../../src/backend/services/pressurePanel');
const item = {
  id: '6',
  itemKey: 'WMR-6',
  title: 'Follow-up',
  world: 'real',
  createdAt: '2026-11-01T00:00:00.000Z',
  doneAt: '2026-12-17T00:00:00.000Z',
  statusCategory: 'done',
  declined: false,
} as Parameters<typeof readPressurePanel>[0];
const settings = { testPipelineOn: false } as Parameters<typeof readPressurePanel>[1];

beforeEach(() => {
  // The viewer may open the follow-up, WMR-6, and one of the two waiting work items.
  state.visible = new Set(['6', '27']);
  state.waiting = [];
  state.released = [];
});

describe('a follow-up’s panel names only the work the viewer may open', () => {
  it('leaves out waiting work the viewer cannot open', async () => {
    state.waiting = [entry('added', '27'), entry('added', '28')];
    const panel = await readPressurePanel(item, settings);
    expect(panel?.waitingItems.map((each) => (each as { key: string }).key)).toEqual(['WMR-27']);
  });

  it('leaves out work told to go ahead that the viewer cannot open', async () => {
    state.released = [entry('released', '27'), entry('released', '28')];
    const panel = await readPressurePanel(item, settings);
    expect(panel?.outcome?.toldToGoAhead.map((ref) => ref.key)).toEqual(['WMR-27']);
    expect(JSON.stringify(panel)).not.toContain('Secret work 28');
  });
});
