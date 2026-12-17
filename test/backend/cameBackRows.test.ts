/**
 * The incidents behind a follow-up's came-back count: keys and dates, only those the viewer
 * may open in Jira, and the rest counted, never named.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  snapshots: {} as Record<string, unknown>,
  audience: 'auto' as string,
  browsable: new Set<string>(),
  visibleKeys: new Set<string>(),
}));

vi.mock('../../src/backend/store/support/settings', () => ({
  readSnapshot: async (name: string) => state.snapshots[name],
  writeSnapshot: async () => undefined,
  readSettings: async () => ({ defaultAudience: state.audience }),
}));
vi.mock('../../src/backend/services/readers', () => ({
  browsableIncidents: async (ids: string[]) => new Set(ids.filter((id) => state.browsable.has(id))),
}));
vi.mock('../../src/backend/jira/issues', () => ({
  jqlList: (keys: string[]) => keys.join(','),
  searchIssues: async (jql: string) =>
    (/key in \((.*)\)/.exec(jql)?.[1] ?? '')
      .split(',')
      .filter((key) => state.visibleKeys.has(key))
      .map((key) => ({ key })),
}));

const { readCameBack, readCameBackRows } = await import('../../src/backend/services/cameBack');

beforeEach(() => {
  state.audience = 'auto';
  state.browsable = new Set(['f1']);
  state.visibleKeys = new Set(['INC-9', 'INC-7']);
  state.snapshots = {
    recurrence: {
      byFollowUp: { f1: 161 },
      episodesByFollowUp: { f1: 4 },
      alertLike: ['f1'],
      items: [],
    },
    'recurrence-matched': {
      f1: [
        { key: 'INC-9', at: '2026-03-01' },
        { key: 'INC-8', at: '2026-02-01' },
        { key: 'INC-7', at: '2026-01-01' },
      ],
    },
  };
});

describe('the incidents behind a came-back count', () => {
  it('lists only those the viewer may open, and counts the rest', async () => {
    expect(await readCameBackRows('f1')).toEqual({
      followUpId: 'f1',
      episodes: 4,
      alerts: 161,
      alertLike: true,
      rows: [
        { key: 'INC-9', at: '2026-03-01' },
        { key: 'INC-7', at: '2026-01-01' },
      ],
      notListed: 159,
    });
  });

  it('says nothing of a follow-up the viewer may not open', async () => {
    state.browsable = new Set();
    expect(await readCameBackRows('f1')).toMatchObject({ episodes: 0, alerts: 0, rows: [] });
  });

  it('names no incident where new sore spots are limited', async () => {
    state.audience = 'limited';
    expect(await readCameBackRows('f1')).toMatchObject({ rows: [], notListed: 161 });
  });

  it('ranks on separate days, with every alert kept beside them', async () => {
    const cameBack = await readCameBack();
    expect(cameBack.counts).toEqual({ f1: 4 });
    expect(cameBack.alerts).toEqual({ f1: 161 });
  });

  it('ranks an older reading on what it counted, and says it the old way', async () => {
    state.snapshots.recurrence = { byFollowUp: { f1: 161 }, items: [] };
    const cameBack = await readCameBack();
    expect(cameBack.counts).toEqual({ f1: 161 });
    expect(cameBack.alerts).toBeUndefined();
  });
});
