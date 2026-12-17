/**
 * The pulse has 120 seconds. It works under a smaller budget, and what it finds and has no time
 * left to evaluate goes on in a queued job; so does its watch for rollbacks.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/backend/services/pipelineCoverage', () => ({
  recheckCoverageAtDone: async () => false,
  awaitingRepositories: async () => new Set(),
}));

const world = vi.hoisted(() => ({
  clock: 0,
  /** How long evaluating one follow-up takes. */
  perSettle: 0,
  deployed: new Set<string>(),
  followUps: [] as unknown[],
  settled: [] as Array<[string, string]>,
  queued: [] as unknown[],
  failing: new Set<string>(),
}));

vi.mock('../../src/backend/jira/deployments', () => ({
  findDeployed: async () => world.deployed,
  findRolledBack: async () => new Set(),
  findAnyRollback: async () => new Set(),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async (filter: { states: string[] }) =>
    filter.states.includes('open') ? [{ id: 's1' }] : [],
  findSoreSpots: async () => [],
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => [],
  markDeploymentLooked: async () => undefined,
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({ recordEvidence: async () => ({}) }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ site: { hasDeploymentInfo: true } }),
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => world.followUps,
}));
vi.mock('../../src/backend/services/acceptance', () => ({ dueForReview: async () => [] }));
vi.mock('../../src/backend/services/deploymentChanges', () => ({
  watchChangeRecords: async () => [],
}));
vi.mock('../../src/backend/services/lifecycle', () => ({
  settleForWorkItem: async (id: string, cause: string) => {
    world.clock += world.perSettle;
    if (world.failing.has(id)) throw new Error('Jira did not answer');
    world.settled.push([id, cause]);
    return [];
  },
  settleSoreSpots: async () => [],
}));
vi.mock('../../src/backend/services/confirmLive', () => ({ ROLLBACK_ON_RECORD: 1 }));
vi.mock('../../src/backend/jobs/queue', () => ({
  enqueue: async (job: unknown) => void world.queued.push(job),
}));

const { pulse, PULSE_BUDGET_MS, settleHandedOn } = await import('../../src/backend/services/pulse');

const awaiting = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    item: { id: `w${index}`, world: 'real', deploymentLookedAt: '2026-12-01T00:00:00.000Z' },
    evaluation: { verdict: 'awaiting_deployment', counts: false },
  }));

beforeEach(() => {
  Object.assign(world, {
    clock: 0,
    perSettle: 0,
    deployed: new Set(),
    followUps: [],
    settled: [],
    queued: [],
    failing: new Set(),
  });
  vi.spyOn(Date, 'now').mockImplementation(() => world.clock);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('the pulse under its budget', () => {
  it('evaluates everything it found when there is time', async () => {
    world.followUps = awaiting(3);
    world.deployed = new Set(['w0', 'w1', 'w2']);
    await pulse(0);
    expect(world.settled.map(([id]) => id)).toEqual(['w0', 'w1', 'w2']);
    expect(world.queued).toEqual([]);
  });

  it('hands the rest to a queued job, and the watch for rollbacks too', async () => {
    world.followUps = awaiting(10);
    world.deployed = new Set(world.followUps.map((_, index) => `w${index}`));
    world.perSettle = PULSE_BUDGET_MS / 4;
    await pulse(0);
    const done = world.settled.map(([id]) => id);
    expect(done.length).toBeLessThan(10);
    expect(world.queued).toEqual([
      { type: 'settle', cause: 'lifecycle', workItemIds: ['w4', 'w5', 'w6', 'w7', 'w8', 'w9'] },
      { type: 'pulse_rollbacks' },
    ]);
  });

  it('one follow-up that fails is logged, and the others are evaluated', async () => {
    world.followUps = awaiting(3);
    world.deployed = new Set(['w0', 'w1', 'w2']);
    world.failing = new Set(['w1']);
    await pulse(0);
    expect(world.settled.map(([id]) => id)).toEqual(['w0', 'w2']);
  });

  it('the queued job evaluates every id it was handed', async () => {
    await settleHandedOn({ type: 'settle', cause: 'rollback', workItemIds: ['w1', 'w2'] });
    expect(world.settled).toEqual([
      ['w1', 'rollback'],
      ['w2', 'rollback'],
    ]);
  });
});
