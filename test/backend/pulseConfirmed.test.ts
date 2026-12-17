/** A follow-up confirmed live by a person is watched for a later rollback, as E1 is. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({
  followUps: [] as unknown[],
  rolledBackStrict: new Set<string>(),
  anyRollback: new Set<string>(),
  asked: [] as string[][],
  searched: [] as string[][],
  waiting: [] as unknown[],
  evidence: [] as Array<Record<string, unknown>>,
  settled: [] as Array<[string, string]>,
}));

vi.mock('../../src/backend/jira/deployments', () => ({
  findDeployed: async (ids: string[]) => {
    world.searched.push(ids);
    return new Set(ids);
  },
  findRolledBack: async () => world.rolledBackStrict,
  findAnyRollback: async (ids: string[]) => {
    world.asked.push(ids);
    return new Set(ids.filter((id) => world.anyRollback.has(id)));
  },
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async (filter: { states: string[] }) =>
    filter.states.includes('healed')
      ? [{ id: 's1', stateAt: new Date().toISOString() }]
      : [{ id: 's2', state: 'open' }],
  findSoreSpots: async () => [],
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => [],
  markDeploymentLooked: async () => undefined,
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  recordEvidence: async (row: Record<string, unknown>) => void world.evidence.push(row),
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ site: { hasDeploymentInfo: true } }),
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async (soreSpots: Array<{ id: string }>) =>
    soreSpots[0]?.id === 's2' ? world.waiting : soreSpots.length ? world.followUps : [],
}));
vi.mock('../../src/backend/services/acceptance', () => ({ dueForReview: async () => [] }));
vi.mock('../../src/backend/services/deploymentChanges', () => ({
  watchChangeRecords: async () => [],
}));
vi.mock('../../src/backend/services/lifecycle', () => ({
  settleForWorkItem: async (id: string, cause: string) => void world.settled.push([id, cause]),
  settleSoreSpots: async () => [],
}));
vi.mock('../../src/backend/services/confirmLive', () => ({ ROLLBACK_ON_RECORD: 1 }));

const { pulse } = await import('../../src/backend/services/pulse');

const confirmed = (id: string, deploymentSeq: number) => ({
  item: { id, world: 'real' },
  evaluation: { counts: true, verdict: 'deployed', evidence: { kind: 'E4', deploymentSeq } },
});

beforeEach(() => {
  Object.assign(world, {
    followUps: [],
    rolledBackStrict: new Set(),
    anyRollback: new Set(),
    asked: [],
    searched: [],
    waiting: [],
    evidence: [],
    settled: [],
  });
});

describe('the pulse watches a confirmation for a later rollback', () => {
  it('a rollback found after the confirmation reopens it', async () => {
    world.followUps = [confirmed('10', 0)];
    world.anyRollback = new Set(['10']);
    await pulse();
    expect(world.evidence).toEqual([
      expect.objectContaining({ workItemId: '10', kind: 'E1', state: 'rolled_back' }),
    ]);
    expect(world.settled).toContainEqual(['10', 'rollback']);
  });

  it('nothing is recorded while the search finds no rollback', async () => {
    world.followUps = [confirmed('10', 0)];
    await pulse();
    expect(world.asked).toEqual([['10']]);
    expect(world.evidence).toEqual([]);
  });

  it('one confirmed over a rollback already on record is not taken back by that rollback', async () => {
    world.followUps = [confirmed('10', 1)];
    world.anyRollback = new Set(['10']);
    await pulse();
    expect(world.evidence).toEqual([]);
  });
});

describe('the pulse does not search Jira for a follow-up deployed long before Done', () => {
  it('its old deployment would be found and stamped now: only its owner confirms it', async () => {
    world.waiting = [
      {
        item: { id: '20', world: 'real' },
        evaluation: { counts: false, verdict: 'awaiting_deployment', deployedBeforeDoneDays: 92 },
      },
      {
        item: { id: '21', world: 'real', deploymentLookedAt: '2026-12-01T00:00:00.000Z' },
        evaluation: { counts: false, verdict: 'awaiting_deployment' },
      },
    ];
    await pulse();
    expect(world.searched[0]).toEqual(['21']);
    expect(world.evidence.map((row) => row.workItemId)).toEqual(['21']);
  });
});

describe('the pulse does not search Jira for a follow-up reopened since it was done', () => {
  it('the deployment from before the reopening would be found and stamped now, and heal it', async () => {
    world.waiting = [
      {
        item: { id: '30', world: 'sample', reopenedAt: '2026-12-17T05:10:00.000Z' },
        evaluation: { counts: false, verdict: 'awaiting_deployment' },
      },
      {
        item: { id: '31', world: 'sample', deploymentLookedAt: '2026-12-01T00:00:00.000Z' },
        evaluation: { counts: false, verdict: 'awaiting_deployment' },
      },
    ];
    await pulse();
    expect(world.searched[0]).toEqual(['31']);
    expect(world.evidence.map((row) => row.workItemId)).toEqual(['31']);
  });
});

describe('the pulse does not search Jira for a follow-up spanning repositories', () => {
  it('a hit could never heal it: only its owner confirms it', async () => {
    world.waiting = [
      {
        item: { id: '40', world: 'real' },
        evaluation: { counts: false, verdict: 'awaiting_deployment', spansRepositories: true },
      },
      {
        item: { id: '41', world: 'real', deploymentLookedAt: '2026-12-01T00:00:00.000Z' },
        evaluation: { counts: false, verdict: 'awaiting_deployment' },
      },
    ];
    await pulse();
    expect(world.searched[0]).toEqual(['41']);
    expect(world.evidence.map((row) => row.workItemId)).toEqual(['41']);
  });
});
