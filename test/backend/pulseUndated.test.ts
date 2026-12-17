/**
 * Jira's deployment search says that a production deployment exists, never when. So a hit is
 * dated only when Sore Spot looked before and found none: the deployment came between the two
 * looks. A deployment already on record at the first look may be months old (a first
 * scaffolding pull request naming the follow-up), so it heals nothing on its own: its owner
 * confirms the fix is live. The pulse watches open follow-ups too, so the usual first look
 * happens long before the work is done.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({
  waiting: [] as unknown[],
  deployed: new Set<string>(),
  /** Any production deployment on record, whatever its state or the rest of the history. */
  anyProduction: new Set<string>(),
  searched: [] as string[][],
  looked: [] as string[][],
  evidence: [] as Array<Record<string, unknown>>,
  settled: [] as string[],
  /** Follow-ups whose sore spots name repositories that have not all reported. */
  awaiting: new Set<string>(),
}));
vi.mock('../../src/backend/services/pipelineCoverage', () => ({
  awaitingRepositories: async (ids: string[]) =>
    new Set(ids.filter((id) => world.awaiting.has(id))),
}));

vi.mock('../../src/backend/jira/deployments', () => ({
  findDeployed: async (ids: string[]) => {
    world.searched.push(ids);
    return new Set(ids.filter((id) => world.deployed.has(id)));
  },
  findAnyProduction: async (ids: string[]) =>
    new Set(ids.filter((id) => world.anyProduction.has(id) || world.deployed.has(id))),
  findRolledBack: async () => new Set(),
  findAnyRollback: async () => new Set(),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async (filter: { states: string[] }) =>
    filter.states.includes('healed') ? [] : [{ id: 's2', state: 'open' }],
  findSoreSpots: async () => [],
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => [],
  markDeploymentLooked: async (ids: string[]) => void world.looked.push(ids),
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  recordEvidence: async (row: Record<string, unknown>) => void world.evidence.push(row),
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ site: { hasDeploymentInfo: true } }),
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async (soreSpots: Array<{ id: string }>) =>
    soreSpots[0]?.id === 's2' ? world.waiting : [],
}));
vi.mock('../../src/backend/services/acceptance', () => ({ dueForReview: async () => [] }));
vi.mock('../../src/backend/services/deploymentChanges', () => ({
  watchChangeRecords: async () => [],
}));
vi.mock('../../src/backend/services/lifecycle', () => ({
  settleForWorkItem: async (id: string) => void world.settled.push(id),
  settleSoreSpots: async () => [],
}));
vi.mock('../../src/backend/services/confirmLive', () => ({ ROLLBACK_ON_RECORD: 1 }));

const { pulse } = await import('../../src/backend/services/pulse');

const LOOKED = '2026-06-01T10:00:00.000Z';
const done = (id: string, extra: object = {}) => ({
  item: { id, world: 'real', statusCategory: 'done', ...extra },
  evaluation: { counts: false, verdict: 'awaiting_deployment' },
});
const open = (id: string, extra: object = {}, evidence?: object) => ({
  item: { id, world: 'real', statusCategory: 'in_progress', ...extra },
  evaluation: { counts: false, verdict: 'not_done', ...(evidence ? { evidence } : {}) },
});

beforeEach(() => {
  Object.assign(world, {
    waiting: [],
    deployed: new Set(),
    anyProduction: new Set(),
    searched: [],
    looked: [],
    evidence: [],
    settled: [],
    awaiting: new Set(),
  });
});

describe('a pipeline’s partial report, and sore spots spanning repositories', () => {
  it('a follow-up whose latest evidence is a partial pipeline report is not watched', async () => {
    world.waiting = [
      {
        item: { id: '8', world: 'real', statusCategory: 'done', deploymentLookedAt: LOOKED },
        evaluation: {
          counts: false,
          verdict: 'awaiting_deployment',
          evidence: { kind: 'E6', state: 'unclear' },
        },
      },
    ];
    world.deployed = new Set(['8']);
    await pulse();
    expect(world.evidence).toEqual([]);
    expect(world.searched.flat()).not.toContain('8');
  });

  it('Jira’s search heals nothing while a repository its sore spot names has not reported', async () => {
    world.waiting = [done('8', { deploymentLookedAt: LOOKED })];
    world.deployed = new Set(['8']);
    world.awaiting = new Set(['8']);
    await pulse();
    expect(world.evidence).toEqual([]);
    expect(world.settled).toEqual([]);
  });
});

describe('a deployment already on record when Sore Spot first looked', () => {
  it('heals nothing on its own: WMR-6’s June scaffolding deploy, marked Done in December', async () => {
    world.waiting = [done('6')];
    world.deployed = new Set(['6']);
    await pulse();
    expect(world.searched).toEqual([['6']]);
    expect(world.evidence).toEqual([]);
    expect(world.settled).toEqual([]);
    // Found, so never marked as looked: the search can never date it.
    expect(world.looked).toEqual([]);
  });
  it('one found while the work item is still open is not dated either', async () => {
    world.waiting = [open('7')];
    world.deployed = new Set(['7']);
    await pulse();
    expect(world.evidence).toEqual([]);
  });
});

describe('a deployment found after a look that found none', () => {
  it('is dated by the pulse that found it, for a done follow-up', async () => {
    world.waiting = [done('8', { deploymentLookedAt: LOOKED })];
    world.deployed = new Set(['8']);
    await pulse();
    expect(world.evidence).toEqual([
      expect.objectContaining({ workItemId: '8', kind: 'E1', state: 'successful' }),
    ]);
    expect(world.settled).toEqual(['8']);
  });
  it('is dated while the work item is open, so a Done months later waits for its owner', async () => {
    world.waiting = [open('9', { deploymentLookedAt: LOOKED })];
    world.deployed = new Set(['9']);
    await pulse();
    expect(world.evidence).toEqual([
      expect.objectContaining({
        workItemId: '9',
        kind: 'E1',
        state: 'successful',
        readHow: expect.stringMatching(/still open/),
      }),
    ]);
  });
});

describe('what the pulse watches', () => {
  it('marks a follow-up looked at, open or done, the first time the search finds nothing', async () => {
    world.waiting = [open('10'), done('11'), done('12', { deploymentLookedAt: LOOKED })];
    await pulse();
    expect(world.searched).toEqual([['10', '11', '12']]);
    expect(world.looked).toEqual([['10', '11']]);
  });
  it('leaves out one already deployed, declined, or reopened', async () => {
    world.waiting = [
      open('13', { deploymentLookedAt: LOOKED }, { kind: 'E1', state: 'successful' }),
      open('14', { declined: true }),
      open('15', { reopenedAt: LOOKED }),
      open('16'),
    ];
    await pulse();
    expect(world.searched).toEqual([['16']]);
  });
});

describe('the first look marks only a follow-up with no production deployment at all', () => {
  it('a mixed or failed history the search gives no verdict on is not marked looked at', async () => {
    world.waiting = [done('17'), open('18')];
    world.anyProduction = new Set(['17']);
    await pulse();
    expect(world.looked).toEqual([['18']]);
  });
});

describe('a rollback on record', () => {
  it('is not overridden by the search on an open follow-up: only a new report or a person heals it', async () => {
    world.waiting = [
      open('19', { deploymentLookedAt: LOOKED }, { kind: 'E1', state: 'rolled_back' }),
      open('20', { deploymentLookedAt: LOOKED }),
    ];
    world.deployed = new Set(['19', '20']);
    await pulse();
    expect(world.searched).toEqual([['20']]);
    expect(world.evidence.map((row) => row.workItemId)).toEqual(['20']);
  });
});
