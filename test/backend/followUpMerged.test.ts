/**
 * A merged pull request that names a follow-up is a code change Sore Spot knows: the time is
 * kept on the work item, so a deployment from before it no longer counts for that follow-up.
 * Only a request whose repository its sore spots do not exclude may note it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  noted: [] as Array<{ id: string; at: string }>,
  places: [] as Array<{ soreSpotId: string; repository?: string; status: string }>,
}));

vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async () => [],
  findSoreSpots: async (ids: string[]) => ids.map((id) => ({ id, state: 'open' })),
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItemByKey: async (key: string) =>
    ({ 'OPS-6': { id: 'w6', itemKey: 'OPS-6' }, 'OPS-7': { id: 'w7', itemKey: 'OPS-7' } })[key],
  listRolesOfWorkItems: async (ids: string[]) =>
    [
      { soreSpotId: 's1', workItemId: 'w6', role: 'follow_up', status: 'approved' },
      { soreSpotId: 's1', workItemId: 'w7', role: 'fix', status: 'approved' },
    ].filter((role) => ids.includes(role.workItemId)),
  noteCodeChange: async (id: string, at: string) => {
    state.noted.push({ id, at });
  },
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    state.places.filter((place) => ids.includes(place.soreSpotId)),
}));
vi.mock('../../src/backend/store/db', () => ({ nowIso: () => '2026-12-08T10:00:00.000Z' }));
vi.mock('../../src/backend/store/ledger/decisions', () => ({ recordDecision: async () => ({}) }));
vi.mock('../../src/backend/writer/effects', () => ({ requestChange: async () => undefined }));
vi.mock('../../src/backend/services/fixFiles', () => ({
  MAX_FILES: 50,
  proposeFiles: async () => ({ added: [], known: [], silent: [] }),
}));

const { receivePullRequestFiles } = await import('../../src/backend/services/pullRequestFiles');

const merged = (keys: string[], repository = 'acme/api') => ({
  kind: 'fix_files' as const,
  repository,
  pullRequestId: 8,
  title: 'The real fix',
  keys,
  paths: ['src/charge.ts'],
});

beforeEach(() => {
  state.noted = [];
  state.places = [{ soreSpotId: 's1', repository: 'acme/api', status: 'approved' }];
});

describe('a merged pull request naming a follow-up', () => {
  it('keeps the time of the merge on the follow-up', async () => {
    await receivePullRequestFiles(merged(['OPS-6']), { repository: 'acme/api' });
    expect(state.noted).toEqual([{ id: 'w6', at: '2026-12-08T10:00:00.000Z' }]);
  });
  it('even when it left no file in place', async () => {
    await receivePullRequestFiles({ ...merged(['OPS-6']), paths: [] }, { repository: 'acme/api' });
    expect(state.noted).toHaveLength(1);
  });
  it('notes nothing for a work item that is not a follow-up', async () => {
    await receivePullRequestFiles(merged(['OPS-7', 'NOPE-1']), { repository: 'acme/api' });
    expect(state.noted).toEqual([]);
  });
  it('notes nothing from a repository the follow-up’s sore spots do not name', async () => {
    await receivePullRequestFiles(merged(['OPS-6'], 'acme/web'), { repository: 'acme/web' });
    expect(state.noted).toEqual([]);
  });
});
