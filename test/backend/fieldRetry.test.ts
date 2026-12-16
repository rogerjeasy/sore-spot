/** A field job that runs before Jira has made the fields comes back later, a bounded number of times. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const world = vi.hoisted(() => ({
  known: false,
  jobs: [] as Array<{
    job: { type: string; followUpIds?: string[]; attempt?: number };
    delay?: number;
  }>,
}));

vi.mock('@forge/kvs', () => ({ kvs: { get: async () => undefined, set: async () => undefined } }));
vi.mock('../../src/backend/services/fieldLookup', () => ({
  lookForPressureFields: async () => world.known,
}));
vi.mock('../../src/backend/jobs/queue', () => ({
  enqueue: async (job: { type: string }, delay?: number) => {
    world.jobs.push({ job, delay });
  },
}));
vi.mock('../../src/backend/jira/writes', () => ({ setAppField: async () => undefined }));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItems: async () => [],
  listFollowUpRoles: async () => [],
}));
vi.mock('../../src/backend/store/support/settings', () => ({ readSettings: async () => ({}) }));
vi.mock('../../src/backend/services/pressure', () => ({
  fieldCountsOf: () => undefined,
  loadPressure: async () => ({ rows: [] }),
}));
vi.mock('../../src/backend/services/linkedNoise', () => ({
  splitNoise: () => ({ ranked: [] }),
}));

const { FIELD_RETRY, refreshPressureFields } = await import('../../src/backend/services/fields');

beforeEach(() => {
  world.known = false;
  world.jobs = [];
});

describe('a field job before the fields exist', () => {
  it('comes back later with the same follow-ups', async () => {
    await refreshPressureFields(['10015']);
    expect(world.jobs).toEqual([
      {
        job: { type: 'fields', followUpIds: ['10015'], attempt: 1 },
        delay: FIELD_RETRY.delaySeconds,
      },
    ]);
  });

  it('stops coming back after its last attempt', async () => {
    await refreshPressureFields(['10015'], FIELD_RETRY.attempts);
    expect(world.jobs).toEqual([]);
  });

  it('writes at once when the fields are known', async () => {
    world.known = true;
    await refreshPressureFields(['10015']);
    expect(world.jobs).toEqual([]);
  });
});
