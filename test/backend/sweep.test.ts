/**
 * The daily sweep runs under a time budget, as the site scan does: past it, the sore spots
 * left to evaluate go on in a new job, and Jira's copies (effects, fields, marks) are handed to
 * jobs of their own. No single job can run into the consumer's 900 seconds.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({
  living: [] as Array<{ id: string; incidentId: string }>,
  settled: [] as string[][],
  queued: [] as unknown[],
  refreshed: 0,
  clock: 0,
  /** How long settling one batch takes. */
  perBatch: 0,
  fieldsKnown: true,
  /** Settling fails outright, or the site cannot be examined. */
  settleFails: false,
  siteFails: false,
}));

vi.mock('../../src/backend/jira/site', () => ({
  detectSite: async () => {
    if (world.siteFails) throw new Error('Jira is down');
    world.refreshed += 1;
    return {};
  },
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ site: {} }),
  readSiteState: async () => undefined,
  writeSiteState: async () => undefined,
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async (filter?: { states?: string[] }) =>
    filter?.states?.includes('healed') ? [] : world.living,
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItems: async () => [],
  listRolesOf: async () => [],
  listFollowUpRoles: async () =>
    Array.from({ length: 250 }, (_, index) => ({ workItemId: `f${index}` })),
}));
vi.mock('../../src/backend/store/ledger/waiting', () => ({ listWaiting: async () => [] }));
vi.mock('../../src/backend/store/ledger/effects', () => ({
  listPendingEffects: async () => [{ id: 'e1' }, { id: 'e2' }],
}));
vi.mock('../../src/backend/services/fieldLookup', () => ({
  backfillIfJustFound: async () => undefined,
  lookForPressureFields: async () => world.fieldsKnown,
}));
vi.mock('../../src/backend/services/lifecycle', () => ({
  settleSoreSpots: async (ids: string[]) => {
    if (world.settleFails) throw new Error('the store refused');
    world.settled.push([...ids]);
    world.clock += world.perBatch;
    return [];
  },
}));
vi.mock('../../src/backend/services/sweepScope', () => ({ healedToRecheck: () => [] }));
vi.mock('../../src/backend/jobs/queue', () => ({
  enqueue: async (job: unknown) => void world.queued.push(job),
  enqueueAll: async (jobs: unknown[]) => void world.queued.push(...jobs),
}));

const { sweep, SWEEP_BUDGET_MS } = await import('../../src/backend/services/sweep');

const ids = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `s${String(index).padStart(3, '0')}`,
    incidentId: String(index),
  }));

beforeEach(() => {
  Object.assign(world, { settled: [], queued: [], refreshed: 0, clock: 0, perBatch: 0 });
  world.fieldsKnown = true;
  world.settleFails = false;
  world.siteFails = false;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(Date, 'now').mockImplementation(() => world.clock);
});

describe('the daily sweep', () => {
  it('stops at its budget and goes on in a new job from where it stopped', async () => {
    world.living = ids(30);
    world.perBatch = SWEEP_BUDGET_MS * 0.6;
    await sweep();
    const first = world.settled.flat();
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThan(30);
    expect(world.queued).toEqual([{ type: 'sweep', after: first.at(-1) }]);

    world.queued = [];
    world.clock = 0;
    await sweep(first.at(-1));
    expect(world.settled.flat()).toEqual(world.living.map((soreSpot) => soreSpot.id));
    // The site is looked at again once a day, not once a job.
    expect(world.refreshed).toBe(1);
  });

  it('hands Jira’s copies to jobs of their own once every sore spot is evaluated', async () => {
    world.living = ids(3);
    await sweep();
    expect(world.queued).toContainEqual({ type: 'effect', effectId: 'e1' });
    expect(world.queued).toContainEqual({ type: 'effect', effectId: 'e2' });
    const fields = world.queued.filter((job) => (job as { type: string }).type === 'fields');
    expect(fields).toHaveLength(3);
    const marks = world.queued.filter((job) => (job as { type: string }).type === 'mark');
    expect(marks.length).toBeGreaterThan(0);
    expect(world.queued.some((job) => (job as { type: string }).type === 'sweep')).toBe(false);
  });

  it('asks no field job while Jira has not made the two fields', async () => {
    world.living = ids(3);
    world.fieldsKnown = false;
    await sweep();
    expect(world.queued.some((job) => (job as { type: string }).type === 'fields')).toBe(false);
  });

  it('still retries Jira’s writes, fields and marks when settling fails', async () => {
    world.living = ids(3);
    world.settleFails = true;
    await sweep();
    expect(world.queued).toContainEqual({ type: 'effect', effectId: 'e1' });
    expect(world.queued.some((job) => (job as { type: string }).type === 'mark')).toBe(true);
  });

  it('settles every sore spot when the site cannot be examined', async () => {
    world.living = ids(3);
    world.siteFails = true;
    await sweep();
    expect(world.settled.flat()).toHaveLength(3);
    expect(world.queued).toContainEqual({ type: 'effect', effectId: 'e1' });
  });
});
