/**
 * The panel's waiting lines name a follow-up only when the viewer may open it: someone who can
 * open the waiting work item but not the follow-up learns nothing of it, not even its key.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = {
  visible: new Set<string>(),
  waiting: [] as object[],
  released: [] as object[],
  incident: false,
};

/** WMR-1's sore spot healed when two follow-ups shipped: WMR-6 and WMR-9. */
const HEALED_SPOT = {
  id: 's1',
  incidentId: '1',
  state: 'healed',
  stateAt: '2026-12-17T08:00:00.000Z',
  world: 'real',
};
const HEALING = {
  id: 't1',
  state: 'healed',
  at: '2026-12-17T08:00:00.000Z',
  evidence: {
    followUps: [
      { workItemId: '6', key: 'WMR-6', counts: true, verdict: 'deployed', hasCode: false },
      { workItemId: '9', key: 'WMR-9', counts: true, verdict: 'deployed', hasCode: false },
    ],
  },
};

const entry = (kind: 'added' | 'released', followUpId: string) => ({
  id: `w-${followUpId}`,
  workItemId: '27',
  workItemKey: 'WMR-27',
  workItemTitle: 'vcl',
  followUpId,
  soreSpotId: 's1',
  kind,
  ref: `r-${followUpId}`,
  world: 'real',
  at: '2026-12-17T08:00:00.000Z',
});

vi.mock('../../src/backend/jira/issues', () => ({
  // Jira answers as the viewer: only the work items they may open.
  searchIssues: async (jql: string) =>
    [...jql.matchAll(/\d+/g)]
      .map((m) => m[0])
      .filter((id) => state.visible.has(id))
      .map((id) => ({ id })),
}));
vi.mock('../../src/backend/services/check', () => ({
  check: async () => ({
    outcome: 'nothing',
    cards: [],
    moreCount: 0,
    rehearsal: false,
    matchedByPathOnly: false,
    workItem: { id: '27', key: 'WMR-27', title: 'vcl' },
  }),
}));
vi.mock('../../src/backend/store/support/settings', () => ({ readSettings: async () => ({}) }));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpotByIncident: async () => (state.incident ? { id: 's1' } : undefined),
  findSoreSpot: async () => (state.incident ? HEALED_SPOT : undefined),
}));
vi.mock('../../src/backend/store/ledger/transitions', () => ({
  listTransitions: async () => [HEALING],
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({ listDecisions: async () => [] }));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => [],
  isUnfinished: () => false,
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => false }));
vi.mock('../../src/backend/sample/status', () => ({ replayDatesFor: async () => undefined }));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItem: async () => undefined,
  findWorkItems: async (ids: string[]) =>
    ids.map((id) => ({ id, itemKey: `WMR-${id}`, title: `Secret title ${id}` })),
}));
vi.mock('../../src/backend/store/ledger/waiting', () => ({
  listWaitingOf: async () => state.waiting,
  listReleasedOf: async () => state.released,
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  latestEvidence: async (ids: string[]) =>
    ids.map((workItemId) => ({ workItemId, state: 'successful', at: '2026-12-17T08:00:00.000Z' })),
}));
vi.mock('../../src/backend/services/pressurePanel', () => ({
  readPressurePanel: async () => undefined,
}));
vi.mock('../../src/backend/services/proofs', () => ({ proofsOf: async () => [] }));
vi.mock('../../src/backend/services/board', () => ({
  toWaitingItems: async (entries: Array<{ followUpId: string }>) =>
    entries.map((e) => ({ waitingFor: { id: e.followUpId, key: `WMR-${e.followUpId}` } })),
}));

const { readPanel } = await import('../../src/backend/services/panel');
const request = { issueId: '27', issueKey: 'WMR-27', viewer: { kind: 'person' as const } };

beforeEach(() => {
  state.visible = new Set(['27']);
  state.waiting = [];
  state.released = [];
  state.incident = false;
});

describe('the panel names only follow-ups the viewer may open', () => {
  it('leaves out a shipped follow-up the viewer cannot open', async () => {
    state.released = [entry('released', '6')];
    const view = await readPanel(request);
    expect(view.wasWaiting).toEqual([]);
    expect(JSON.stringify(view)).not.toContain('WMR-6');
  });

  it('names one they can open by key and date, without its title', async () => {
    state.visible.add('6');
    state.released = [entry('released', '6')];
    const view = await readPanel(request);
    expect(view.wasWaiting).toEqual([
      { followUp: { id: '6', key: 'WMR-6' }, shippedAt: '2026-12-17T08:00:00.000Z' },
    ]);
    expect(JSON.stringify(view)).not.toContain('Secret title');
  });

  it('leaves out a follow-up still waited for that the viewer cannot open', async () => {
    state.waiting = [entry('added', '6'), entry('added', '7')];
    state.visible.add('7');
    const view = await readPanel(request);
    expect(view.waiting.map((item) => item.waitingFor.key)).toEqual(['WMR-7']);
  });
});

describe('the healed line on an incident names only follow-ups the viewer may open', () => {
  const healedLineFor = async (visible: string[]) => {
    state.incident = true;
    state.visible = new Set(['27', ...visible]);
    return (await readPanel(request)).incident?.healedLine;
  };

  it('names each follow-up the viewer may open', async () => {
    const line = await healedLineFor(['6', '9']);
    expect(line).toContain('WMR-6');
    expect(line).toContain('WMR-9');
  });

  it('leaves out a follow-up the viewer cannot open', async () => {
    const line = await healedLineFor(['6']);
    expect(line).toContain('WMR-6');
    expect(line).not.toContain('WMR-9');
  });

  it('says only the day when the viewer may open none of them', async () => {
    expect(await healedLineFor([])).toBe('Healed 17 December 2026.');
  });
});
