/**
 * The loader builds the world it is asked for, and says which one is here: the status the
 * start screen reads names the world and the records its three steps point at.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as JiraRecords from '../../src/backend/sample/jiraRecords';
import type { DemoStatus } from '../../src/shared/views/start';

const state = vi.hoisted(() => ({
  statuses: [] as DemoStatus[],
  projects: [] as string[],
  current: { state: 'loading' } as DemoStatus,
}));

vi.mock('../../src/backend/sample/status', () => ({
  readDemoStatus: async () => state.current,
  writeDemoStatus: async (_kind: string, status: DemoStatus) => {
    state.statuses.push(status);
  },
  describeFailure: (error: unknown) => String(error),
  describeLoadFailure: (error: unknown) => String(error),
}));
vi.mock('../../src/backend/sample/jiraRecords', async (original) => {
  const actual = await original<typeof JiraRecords>();
  type World = Parameters<typeof actual.pastIssues>[0];
  return {
    ...actual,
    createProjectFor: async (world: World) => {
      state.projects.push(world.project.name);
      return { id: 'p1', key: world.project.keys[0], name: world.project.name };
    },
    createJiraRecords: async (world: World, plan: { project: unknown }) => {
      const issues = [...world.issues, ...actual.pastIssues(world)];
      const records = issues.map((issue, index) => [
        issue.ref,
        { id: `${10000 + index}`, key: `${world.project.keys[0]}-${index + 1}`, issue },
      ]);
      return { project: plan.project, records: new Map(records as never) };
    },
  };
});
vi.mock('../../src/backend/sample/catalogueLoader', () => ({
  loadCatalogue: async () => undefined,
  recordOf: (context: { created: { records: Map<string, unknown> } }, ref: string) => {
    const record = context.created.records.get(ref);
    if (!record) throw new Error(`no record ${ref}`);
    return record;
  },
}));
vi.mock('../../src/backend/sample/ledgerLoader', () => ({ loadLedger: async () => undefined }));
vi.mock('../../src/backend/jobs/queue', () => ({ enqueue: async () => undefined }));
vi.mock('../../src/backend/store/support/records', () => ({
  listCreated: async () => [],
  rememberCreated: async () => true,
  forgetCreated: async () => undefined,
  removeWorld: async () => undefined,
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({ listSoreSpots: async () => [] }));
vi.mock('../../src/backend/services/ownIncident', () => ({ forgetOwnIncidentIn: async () => {} }));
vi.mock('../../src/backend/jira/projects', () => ({ trashProject: async () => undefined }));

const { loadSampleWorld } = await import('../../src/backend/sample/loader');
const BY = { accountId: 'u', name: 'Admin' };

beforeEach(() => {
  state.statuses = [];
  state.projects = [];
  state.current = { state: 'loading' };
});

const last = (): DemoStatus => state.statuses[state.statuses.length - 1] as DemoStatus;

describe('loading a chosen sample world', () => {
  it('builds Wikimedia when Wikimedia is chosen, and says so', async () => {
    await loadSampleWorld(BY, 'wikimedia');
    expect(state.projects).toEqual(['Wikimedia public record, replayed (sample)']);
    expect(state.statuses[0]).toEqual({ state: 'loading', world: 'wikimedia', projectKey: 'WMR' });
    const ready = last();
    expect(ready).toMatchObject({ state: 'ready', world: 'wikimedia', projectKey: 'WMR' });
    expect(ready.records?.change?.title).toContain('Gerrit 571697');
    expect(ready.records?.followUp?.title).toContain('T216140');
    expect(ready.records?.awaiting).toBeUndefined();
    expect(ready.records?.repository).toBe('wikimedia/operations-puppet');
    expect(
      ready.records?.examples?.every(
        (example) => !example.workItem || example.workItem.key.startsWith('WMR-'),
      ),
    ).toBe(true);
  });

  it('builds Fernhill for a job queued before there were two worlds', async () => {
    await loadSampleWorld(BY);
    expect(state.projects).toEqual(['Fernhill Tickets (sample)']);
    expect(last()).toMatchObject({ state: 'ready', world: 'fernhill', projectKey: 'FERN' });
    expect(last().records?.awaiting?.key).toMatch(/^FERN-/);
  });

  it('does nothing on a second delivery of the same job', async () => {
    state.current = { state: 'loading', world: 'wikimedia', projectKey: 'WMR' };
    await loadSampleWorld(BY, 'wikimedia');
    expect(state.statuses).toEqual([]);
  });
});
