/**
 * One pass over every proposed file: each sore spot is approved under the same right as its
 * own review (edit its incident in Jira, asked again now), only the files the person saw that
 * still wait are approved, and the decision keeps their name.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  editable: new Set<string>(),
  soreSpots: {} as Record<string, { id: string; incidentId: string; state: string; world: string }>,
  entries: [] as Record<string, unknown>[],
  updated: [] as [string, unknown][],
  decisions: [] as Record<string, unknown>[],
  followUps: [] as { soreSpotId: string; item: Record<string, unknown> }[],
  browsable: new Set<string>(),
}));

vi.mock('../../src/backend/jira/viewerReader', () => ({
  canEdit: async (incidentId: string) => state.editable.has(incidentId),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpot: async (id: string) => state.soreSpots[id],
  listSoreSpots: async () => Object.values(state.soreSpots),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntries: async (id: string) => state.entries.filter((entry) => entry.soreSpotId === id),
  listEntriesOf: async (ids: string[]) =>
    state.entries.filter((entry) => ids.includes(entry.soreSpotId as string)),
  updateEntry: async (id: string, changes: unknown) => {
    state.updated.push([id, changes]);
    return 1;
  },
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
  recordDecision: async (decision: Record<string, unknown>) => {
    state.decisions.push(decision);
    return { id: 'd1' };
  },
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ silentFiles: ['**/package-lock.json'] }),
}));
vi.mock('../../src/backend/services/readers', () => ({
  readableIds: async (soreSpots: { id: string; incidentId: string }[]) =>
    new Set(soreSpots.map((each) => each.id)),
  visibleToViewer: async (followUps: { item: { id: string } }[]) => ({
    followUps: followUps.filter((each) => state.browsable.has(each.item.id)),
    waiting: [],
    unchecked: 0,
  }),
}));

vi.mock('../../src/backend/store/catalogue/modelDrafts', () => ({ draftsOf: async () => [] }));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => state.followUps,
  isUnfinished: () => true,
}));
vi.mock('../../src/backend/store/catalogue/cards', () => ({ latestCard: async () => undefined }));

vi.mock('../../src/backend/services/linkedNoise', () => ({ isLinkedNoise: () => false }));

const { approveProposals, countProposals, readProposals } =
  await import('../../src/backend/services/proposals');

const ME = { accountId: 'me', name: 'Tom Okafor' };

const entry = (id: string, soreSpotId: string, change: Record<string, unknown> = {}) => ({
  id,
  soreSpotId,
  kind: 'file',
  path: `src/${id}.ts`,
  source: 'pull_request',
  status: 'proposed',
  reason: 'pull request #1 in acme/pay',
  addedAt: '2026-12-01',
  ...change,
});

beforeEach(() => {
  state.editable = new Set(['i1']);
  state.soreSpots = {
    s1: { id: 's1', incidentId: 'i1', state: 'proposed', world: 'real' },
    s2: { id: 's2', incidentId: 'i2', state: 'open', world: 'real' },
  };
  state.entries = [
    entry('a', 's1'),
    entry('b', 's1', { status: 'removed' }),
    entry('c', 's1'),
    entry('d', 's2'),
  ];
  state.updated = [];
  state.decisions = [];
  state.followUps = [];
  state.browsable = new Set();
});

describe('approving proposed files in one pass', () => {
  it('approves, with the person’s name, only what they saw that still waits', async () => {
    const said = await approveProposals([{ soreSpotId: 's1', entryIds: ['a', 'b'] }], ME);
    expect(state.updated).toEqual([['a', { status: 'approved' }]]);
    expect(state.decisions).toMatchObject([
      { soreSpotId: 's1', kind: 'approve_files', byAccountId: 'me', byName: 'Tom Okafor' },
    ]);
    expect(said).toBe('Approved, with your name: 1 file on 1 incident. They now count hits.');
  });

  it('leaves an incident the person may not edit untouched, and says so', async () => {
    const said = await approveProposals(
      [
        { soreSpotId: 's1', entryIds: ['a', 'c'] },
        { soreSpotId: 's2', entryIds: ['d'] },
      ],
      ME,
    );
    expect(state.updated.map(([id]) => id)).toEqual(['a', 'c']);
    expect(said).toContain('1 incident needed the right to edit it, so its files were left.');
  });

  it('approves nothing on a sore spot that went silent meanwhile', async () => {
    state.soreSpots.s1 = { ...state.soreSpots.s1, state: 'healed' } as never;
    const said = await approveProposals([{ soreSpotId: 's1', entryIds: ['a'] }], ME);
    expect(state.updated).toEqual([]);
    expect(said).toContain('had its files decided already');
  });

  it('refuses an empty pass', async () => {
    await expect(approveProposals([{ soreSpotId: 's1', entryIds: [] }], ME)).rejects.toThrow(
      'Nothing was chosen to approve.',
    );
  });

  it('counts for the viewer only the incidents they may edit', async () => {
    expect(await countProposals()).toBe(1);
    state.editable = new Set(['i1', 'i2']);
    expect(await countProposals()).toBe(2);
    state.editable = new Set();
    expect(await countProposals()).toBe(0);
  });
});

describe('the follow-ups a proposal names', () => {
  const followUp = (id: string, key: string) => ({
    soreSpotId: 's1',
    item: { id, itemKey: key, title: `Title of ${key}` },
  });

  it('names only the follow-ups the viewer may open, and counts the rest', async () => {
    state.followUps = [followUp('f1', 'PAY-1'), followUp('f2', 'SEC-9')];
    state.browsable = new Set(['f1']);
    const [item] = (await readProposals('me')).items;
    expect(item?.followUps.map((each) => each.key)).toEqual(['PAY-1']);
    expect(item?.hiddenFollowUps).toBe(1);
    expect(JSON.stringify(item)).not.toContain('SEC-9');
  });
});
