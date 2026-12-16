/** A new site: Jira makes the two fields after the install, and Sore Spot finds them later. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SiteState } from '../../src/shared/settings';

const BOTH = { runInto: 'customfield_10050', workWaiting: 'customfield_10051' };

const world = vi.hoisted(() => ({
  site: undefined as unknown as SiteState,
  onSite: {} as { runInto?: string; workWaiting?: string },
  looks: 0,
  jobs: [] as Array<{ job: { type: string; attempt?: number }; delay?: number }>,
}));

vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ site: world.site }),
  readSiteState: async () => world.site,
  writeSiteState: async (state: SiteState) => {
    world.site = state;
  },
}));
vi.mock('../../src/backend/jira/site', () => ({
  readFieldPlaces: async () => {
    world.looks += 1;
    return { pressureFields: { ...world.onSite } };
  },
}));
vi.mock('../../src/backend/jobs/queue', () => ({
  enqueue: async (job: { type: string; attempt?: number }, delay?: number) => {
    world.jobs.push({ job, delay });
  },
}));

const { lookForPressureFields } = await import('../../src/backend/services/fieldLookup');

beforeEach(() => {
  world.site = {
    installedAt: '',
    baseUrl: '',
    priorityOrder: [],
    hasCodeHost: false,
    hasDeploymentInfo: false,
    pressureFields: {},
    detectedAt: '',
  };
  world.onSite = {};
  world.looks = 0;
  world.jobs = [];
});

describe('lookForPressureFields', () => {
  it('looks, finds both fields, keeps them, and writes every follow-up’s values', async () => {
    world.onSite = BOTH;
    expect(await lookForPressureFields()).toBe(true);
    expect(world.site.pressureFields).toEqual(BOTH);
    expect(world.jobs.map(({ job }) => job.type)).toEqual(['fields_all']);
  });

  it('does not ask Jira again within a minute while the fields are still missing', async () => {
    expect(await lookForPressureFields()).toBe(false);
    world.onSite = BOTH;
    expect(await lookForPressureFields()).toBe(false);
    expect(world.looks).toBe(1);
    expect(world.jobs).toEqual([]);
  });

  it('costs no look once the fields are known', async () => {
    world.site = { ...world.site, pressureFields: BOTH };
    expect(await lookForPressureFields()).toBe(true);
    expect(world.looks).toBe(0);
  });
});
