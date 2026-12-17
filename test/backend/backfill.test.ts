/**
 * Past commits' files, through the bridge: proposed to the sore spots whose incident, fix or
 * follow-up the commits name, or whose summary carries another tracker's id, for the owner to
 * approve. Keys Sore Spot does not know are ignored, a silent sore spot takes nothing, and a
 * scoped pairing proposes only to sore spots of its own repository. The store and Jira are
 * replaced; each test sets up what they hold.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeBackfillRequest } from '../../src/shared/bridge/protocol';

const state = vi.hoisted(() => ({
  soreSpots: [] as Array<{
    id: string;
    incidentId: string;
    incidentKey: string;
    state: string;
    world: string;
  }>,
  items: [] as Array<{ id: string; itemKey: string; title: string }>,
  roles: [] as Array<{ soreSpotId: string; workItemId: string; role: string }>,
  places: [] as Array<{ soreSpotId: string; repository?: string; status: string }>,
  proposed: new Set<string>(),
  proposals: [] as Array<{ soreSpotId: string; paths: string[]; reason?: string; source: string }>,
  decisions: [] as Array<{ soreSpotId: string; reason: string }>,
  comments: [] as Array<{ issueId: string; lines: string[] }>,
}));

vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async () => state.soreSpots,
  findSoreSpot: async (id: string) => state.soreSpots.find((each) => each.id === id),
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItems: async (ids: string[]) => state.items.filter((item) => ids.includes(item.id)),
  findWorkItemByKey: async (key: string) => state.items.find((item) => item.itemKey === key),
  listRolesOf: async (ids: string[]) => state.roles.filter((role) => ids.includes(role.soreSpotId)),
  listRolesOfWorkItems: async (ids: string[]) =>
    state.roles.filter((role) => ids.includes(role.workItemId)),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    state.places.filter((place) => ids.includes(place.soreSpotId)),
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
  recordDecision: async (decision: { soreSpotId: string; reason: string }) => {
    state.decisions.push(decision);
    return { id: `d${state.decisions.length}`, ...decision };
  },
}));
vi.mock('../../src/backend/writer/effects', () => ({
  requestChange: async (effect: { issueId: string; lines: string[] }) => {
    state.comments.push({ issueId: effect.issueId, lines: effect.lines });
  },
}));
vi.mock('../../src/backend/services/fixFiles', () => ({
  MAX_FILES: 50,
  proposeFiles: async (proposal: {
    soreSpot: { id: string };
    paths: string[];
    reason?: string;
    source: string;
  }) => {
    const added = proposal.paths.filter((path) => {
      const key = `${proposal.soreSpot.id}:${path}`;
      if (state.proposed.has(key)) return false;
      state.proposed.add(key);
      return true;
    });
    state.proposals.push({
      soreSpotId: proposal.soreSpot.id,
      paths: added,
      reason: proposal.reason,
      source: proposal.source,
    });
    return { added, known: [], silent: [] };
  },
}));

const { receiveBackfill, receiveBackfillKeys } =
  await import('../../src/backend/services/backfill');
const { receivePullRequestFiles } = await import('../../src/backend/services/pullRequestFiles');

const REPOSITORY = 'wikimedia/operations-puppet';
const request = (items: BridgeBackfillRequest['items']): BridgeBackfillRequest => ({
  kind: 'backfill',
  repository: REPOSITORY,
  items,
});

beforeEach(() => {
  state.soreSpots = [
    { id: 's1', incidentId: 'i1', incidentKey: 'WMF-1', state: 'open', world: 'sample' },
    { id: 's2', incidentId: 'i2', incidentKey: 'WMF-2', state: 'healed', world: 'sample' },
  ];
  state.items = [
    { id: 'i1', itemKey: 'WMF-1', title: '2019-02-11 varnish: upload unreachable' },
    { id: 'f1', itemKey: 'WMF-7', title: 'T216140: test VCL changes against every cluster' },
    { id: 'x1', itemKey: 'WMF-8', title: 'Fix: Gerrit 488445' },
    { id: 'i2', itemKey: 'WMF-2', title: 'Port saturation' },
  ];
  state.roles = [
    { soreSpotId: 's1', workItemId: 'f1', role: 'follow_up' },
    { soreSpotId: 's1', workItemId: 'x1', role: 'fix' },
  ];
  state.places = [];
  state.proposed = new Set();
  state.proposals = [];
  state.decisions = [];
  state.comments = [];
});

describe('receiveBackfill', () => {
  it('proposes files to the sore spot its incident, fix or follow-up names', async () => {
    const reply = await receiveBackfill(
      request([
        { key: 'WMF-1', paths: ['modules/varnish/manifests/instance.pp'], commits: 2 },
        { key: 'WMF-8', paths: ['modules/varnish/manifests/wikimedia_vcl.pp'], commits: 1 },
        { key: 'WMF-7', paths: ['modules/varnish/manifests/instance.pp'], commits: 1 },
      ]),
      undefined,
    );
    expect(reply).toEqual({
      kind: 'backfill',
      keysSeen: 3,
      matched: 3,
      filesProposed: 2,
      ignored: 0,
    });
    expect(state.proposals[0]).toMatchObject({
      soreSpotId: 's1',
      source: 'pull_request',
      reason: `past commits naming WMF-1 in ${REPOSITORY}`,
    });
  });
  it('finds another tracker’s id only in the summary of a work item it knows', async () => {
    const reply = await receiveBackfill(
      request([
        { ref: 'T216140', paths: ['modules/varnish/manifests/wikimedia_vcl.pp'], commits: 4 },
        { ref: 'T2161400', paths: ['a.pp'], commits: 1 },
        { ref: 'T999', paths: ['b.pp'], commits: 1 },
      ]),
      undefined,
    );
    expect(reply).toMatchObject({ keysSeen: 3, matched: 1, filesProposed: 1, ignored: 2 });
    expect(state.proposals.map((each) => each.reason)).toEqual([
      `past commits naming T216140 in ${REPOSITORY}`,
    ]);
  });
  it('ignores keys it does not know, and a silent sore spot takes nothing', async () => {
    const reply = await receiveBackfill(
      request([
        { key: 'OPS-404', paths: ['a.pp'], commits: 1 },
        { key: 'WMF-2', paths: ['b.pp'], commits: 1 },
      ]),
      undefined,
    );
    expect(reply).toMatchObject({ matched: 0, filesProposed: 0, ignored: 2 });
    expect(state.proposals).toHaveLength(0);
    expect(state.comments).toHaveLength(0);
  });
  it('tells the owner once per sore spot, and nothing the second time', async () => {
    const items = [
      { key: 'WMF-1', paths: ['a.pp'], commits: 1 },
      { ref: 'T216140', paths: ['b.pp'], commits: 1 },
    ];
    await receiveBackfill(request(items), undefined);
    expect(state.comments).toHaveLength(1);
    expect(state.comments[0]?.issueId).toBe('i1');
    expect(state.comments[0]?.lines).toContain('WMF-1: a.pp');
    expect(state.comments[0]?.lines.join(' ')).toMatch(/warn nobody until the incident’s owner/);
    expect(state.decisions).toHaveLength(1);
    const again = await receiveBackfill(request(items), undefined);
    expect(again.filesProposed).toBe(0);
    expect(state.comments).toHaveLength(1);
  });
  it('never proposes the files the whole repository shares, and at most 10 a key', async () => {
    const code = Array.from({ length: 12 }, (_, i) => `modules/m${i}/init.pp`);
    await receiveBackfill(
      request([
        {
          key: 'WMF-1',
          paths: ['CONTRIBUTORS', '.rubocop.yml', 'rake_modules/tasks/spdx.rb', ...code],
          commits: 3,
        },
      ]),
      undefined,
    );
    expect(state.proposals[0]?.paths).toEqual(code.slice(0, 10));
  });
  it('proposes nothing for an umbrella task named by more than 50 commits', async () => {
    const reply = await receiveBackfill(
      request([{ ref: 'T216140', paths: ['modules/varnish/manifests/a.pp'], commits: 51 }]),
      undefined,
    );
    expect(reply).toMatchObject({ matched: 1, filesProposed: 0 });
    expect(state.proposals).toHaveLength(0);
    expect(state.comments).toHaveLength(0);
  });
  it('a scoped pairing proposes only to sore spots of its own repository', async () => {
    state.places = [{ soreSpotId: 's1', repository: 'acme/other', status: 'approved' }];
    const reply = await receiveBackfill(request([{ key: 'WMF-1', paths: ['a.pp'], commits: 1 }]), {
      repository: REPOSITORY,
      singleRepository: true,
    });
    expect(reply).toMatchObject({ matched: 0, ignored: 1 });
    state.places = [{ soreSpotId: 's1', repository: REPOSITORY, status: 'approved' }];
    const ours = await receiveBackfill(request([{ key: 'WMF-1', paths: ['a.pp'], commits: 1 }]), {
      repository: REPOSITORY,
      singleRepository: true,
    });
    expect(ours).toMatchObject({ matched: 1, filesProposed: 1 });
  });
});

describe('receivePullRequestFiles, from a scoped pairing', () => {
  const merged = {
    kind: 'fix_files' as const,
    repository: 'acme/api',
    pullRequestId: 3,
    title: 'WMF-1 fix',
    keys: ['WMF-1'],
    paths: ['a.pp'],
  };
  it('proposes nothing to a sore spot whose places name another repository', async () => {
    state.places = [{ soreSpotId: 's1', repository: REPOSITORY, status: 'approved' }];
    expect(
      await receivePullRequestFiles(merged, { repository: 'acme/api', singleRepository: true }),
    ).toEqual({
      kind: 'fix_files',
      soreSpots: 0,
      proposed: 0,
    });
  });
  it('leaves out the files the whole repository shares', async () => {
    const reply = await receivePullRequestFiles(
      { ...merged, paths: ['CHANGELOG.md', '.github/workflows/ci.yml', 'a.pp', 'yarn.lock'] },
      undefined,
    );
    expect(reply).toMatchObject({ soreSpots: 1, proposed: 1 });
    expect(state.proposals[0]?.paths).toEqual(['a.pp']);
  });
  it('proposes nothing when it changed only files the whole repository shares', async () => {
    const reply = await receivePullRequestFiles(
      { ...merged, paths: ['CONTRIBUTORS', 'Gemfile.lock'] },
      undefined,
    );
    expect(reply).toMatchObject({ proposed: 0 });
    expect(state.proposals).toHaveLength(0);
  });
  it('the shared secret proposes as before', async () => {
    state.places = [{ soreSpotId: 's1', repository: REPOSITORY, status: 'approved' }];
    expect(await receivePullRequestFiles(merged, undefined)).toMatchObject({ soreSpots: 1 });
  });
});

describe('receiveBackfillKeys: the preflight', () => {
  const ask = (keys: string[], refs: string[]) =>
    ({ kind: 'backfill_keys', repository: REPOSITORY, keys, refs }) as const;

  it('says which keys and ids name an open sore spot, and proposes nothing', async () => {
    const reply = await receiveBackfillKeys(
      ask(['WMF-1', 'WMF-7', 'WMF-8', 'WMF-2', 'OPS-404'], ['T216140', 't216140', 'T2161400']),
      undefined,
    );
    // WMF-2 is the incident of a healed sore spot: silent, so not known here.
    expect(reply).toEqual({
      kind: 'backfill_keys',
      asked: 8,
      keys: ['WMF-1', 'WMF-7', 'WMF-8'],
      refs: ['T216140', 't216140'],
    });
    expect(state.proposals).toHaveLength(0);
    expect(state.comments).toHaveLength(0);
  });
  it('agrees with the files that would be taken, key by key', async () => {
    const keys = ['WMF-1', 'WMF-2', 'OPS-404'];
    const known = await receiveBackfillKeys(ask(keys, ['T216140', 'T1']), undefined);
    const taken = await receiveBackfill(
      request([
        ...keys.map((key) => ({ key, paths: [`${key}.pp`], commits: 1 })),
        { ref: 'T216140', paths: ['t.pp'], commits: 1 },
        { ref: 'T1', paths: ['u.pp'], commits: 1 },
      ]),
      undefined,
    );
    expect(known.keys.length + known.refs.length).toBe(taken.matched);
  });
  it('a scoped pairing knows only the sore spots of its own repository', async () => {
    state.places = [{ soreSpotId: 's1', repository: 'acme/other', status: 'approved' }];
    const reply = await receiveBackfillKeys(ask(['WMF-1'], ['T216140']), {
      repository: REPOSITORY,
      singleRepository: true,
    });
    expect(reply).toMatchObject({ asked: 2, keys: [], refs: [] });
  });
  it('asks nothing of the store for an empty request', async () => {
    expect(await receiveBackfillKeys(ask([], []), undefined)).toEqual({
      kind: 'backfill_keys',
      asked: 0,
      keys: [],
      refs: [],
    });
  });
});
