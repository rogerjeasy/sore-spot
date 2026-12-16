/** Who may do what: the checks are asked of Jira as the viewer, before anything is queued. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const jira = vi.hoisted(() => ({
  admin: false,
  canCreate: false,
  canEdit: false,
  visible: new Set<string>(),
  searches: [] as string[],
  failSearch: false,
  queued: [] as unknown[],
  demo: { state: 'absent' } as { state: string; records?: { incident?: { id: string } } },
}));

vi.mock('../../src/backend/jira/viewerReader', () => ({
  isJiraAdmin: async () => jira.admin,
  canCreateIn: async () => jira.canCreate,
  canEdit: async () => jira.canEdit,
}));
vi.mock('../../src/backend/jira/issues', () => ({
  jqlList: (values: string[]) => values.join(', '),
  searchIssues: async (jql: string, options: { as: string; limit: number }) => {
    jira.searches.push(`${options.as}: ${jql}`);
    if (jira.failSearch) throw new Error('Jira is down');
    const ids = /id in \(([^)]*)\)/.exec(jql)?.[1]?.split(', ') ?? [];
    return ids.filter((id) => jira.visible.has(id)).map((id) => ({ id }));
  },
}));
vi.mock('../../src/backend/jobs/queue', () => ({
  enqueue: async (job: unknown) => {
    jira.queued.push(job);
  },
}));
vi.mock('../../src/backend/sample/status', () => ({
  readDemoStatus: async () => jira.demo,
  writeDemoStatus: async () => undefined,
}));
vi.mock('../../src/backend/services/workItems', () => ({
  UserError: class UserError extends Error {},
}));
vi.mock('../../src/backend/store/support/records', () => ({
  latestScan: async () => undefined,
  startScan: async () => ({ id: 'scan1' }),
  listKnownFiles: async () => [],
}));
for (const path of [
  '../../src/backend/services/bridgePairing',
  '../../src/backend/jira/projects',
  '../../src/backend/services/progress',
  '../../src/backend/store/catalogue/footprint',
  '../../src/backend/store/catalogue/soreSpots',
  '../../src/backend/store/support/settings',
  '../../src/backend/services/recurrence',
  '../../src/backend/services/sweep',
  '../../src/backend/services/followUps',
  '../../src/backend/services/formation',
]) {
  vi.doMock(path, () => ({}));
}

const start = await import('../../src/backend/services/start');
const { requestScanByViewer } = await import('../../src/backend/services/siteScan');
const { readableIds, mayRead, IDS_PER_SEARCH } = await import('../../src/backend/services/readers');

beforeEach(() => {
  Object.assign(jira, {
    admin: false,
    canCreate: false,
    canEdit: false,
    visible: new Set<string>(),
    searches: [],
    failSearch: false,
    queued: [],
    demo: { state: 'absent' },
  });
});

const FORM = {
  whatBroke: 'Bills sent twice',
  promised: 'Idempotency keys',
  service: '',
  projectId: '10000',
};

describe('the sample world and the site scan need a Jira admin', () => {
  it.each([
    ['loading the sample world', () => start.requestSampleLoad({ accountId: 'u' }), 'absent'],
    ['removing the sample world', () => start.requestSampleRemove(), 'ready'],
    ['reading the site again', () => requestScanByViewer('u'), 'absent'],
  ])('%s is refused to a non-admin, and nothing is queued', async (_label, run, demoState) => {
    jira.demo = { state: demoState };
    await expect(run()).rejects.toThrow(/Jira admin/);
    expect(jira.queued).toEqual([]);
  });
  it.each([
    [
      'loading the sample world',
      () => start.requestSampleLoad({ accountId: 'u' }),
      'absent',
      'sample_load',
    ],
    ['removing the sample world', () => start.requestSampleRemove(), 'ready', 'sample_remove'],
    ['reading the site again', () => requestScanByViewer('u'), 'absent', 'scan'],
  ])('%s is queued for an admin', async (_label, run, demoState, type) => {
    jira.admin = true;
    jira.demo = { state: demoState };
    await run();
    expect(jira.queued).toEqual([expect.objectContaining({ type })]);
  });
});

describe('a sample load that failed', () => {
  it('is loaded again, which resumes it', async () => {
    jira.admin = true;
    jira.demo = { state: 'failed', failedWhile: 'loading' } as typeof jira.demo;
    await start.requestSampleLoad({ accountId: 'u' });
    expect(jira.queued).toEqual([expect.objectContaining({ type: 'sample_load' })]);
  });
  it('is never loaded over a removal that stopped halfway', async () => {
    jira.admin = true;
    jira.demo = { state: 'failed', failedWhile: 'removing' } as typeof jira.demo;
    await expect(start.requestSampleLoad({ accountId: 'u' })).rejects.toThrow(/Remove it again/);
    await start.requestSampleRemove();
    expect(jira.queued).toEqual([expect.objectContaining({ type: 'sample_remove' })]);
  });
});

describe('choosing a sample world', () => {
  it('queues the world that was chosen', async () => {
    jira.admin = true;
    await start.requestSampleLoad({ accountId: 'u' }, 'wikimedia');
    expect(jira.queued).toEqual([
      expect.objectContaining({ type: 'sample_load', world: 'wikimedia' }),
    ]);
  });
  it('refuses a world it does not know, and queues nothing', async () => {
    jira.admin = true;
    const unknown = 'atlantis' as Parameters<typeof start.requestSampleLoad>[1];
    await expect(start.requestSampleLoad({ accountId: 'u' }, unknown)).rejects.toThrow(
      /no such sample world/,
    );
    expect(jira.queued).toEqual([]);
  });
  it('finishes a load that stopped halfway before loading another world', async () => {
    jira.admin = true;
    jira.demo = { state: 'failed', failedWhile: 'loading', world: 'fernhill' } as typeof jira.demo;
    await expect(start.requestSampleLoad({ accountId: 'u' }, 'wikimedia')).rejects.toThrow(
      /Fernhill Tickets \(sample\) stopped loading partway/,
    );
    expect(jira.queued).toEqual([]);
    await start.requestSampleLoad({ accountId: 'u' }, 'fernhill');
    expect(jira.queued).toEqual([expect.objectContaining({ world: 'fernhill' })]);
  });
});

describe('making your own incident needs the right to create work in the project', () => {
  it('is refused without it', async () => {
    await expect(start.requestOwnIncident(FORM, { accountId: 'u' })).rejects.toThrow(
      /cannot create/,
    );
    expect(jira.queued).toEqual([]);
  });
  it('is queued with it', async () => {
    jira.canCreate = true;
    await start.requestOwnIncident(FORM, { accountId: 'u' });
    expect(jira.queued).toEqual([expect.objectContaining({ type: 'own_incident' })]);
  });
  it('removing it needs the right to edit the incident, or a Jira admin', async () => {
    jira.demo = { state: 'ready', records: { incident: { id: '55' } } };
    await expect(start.requestOwnRemove()).rejects.toThrow(/right to edit/);
    jira.canEdit = true;
    await start.requestOwnRemove();
    expect(jira.queued).toEqual([expect.objectContaining({ type: 'own_incident_remove' })]);
  });
});

describe('readers: every incident-derived row is checked as the viewer', () => {
  const soreSpot = (id: string, incidentId: string) => ({ id, incidentId });

  it('a shared sore spot is shown only to someone who may open its incident', async () => {
    jira.visible = new Set(['1']);
    const readable = await readableIds([soreSpot('a', '1'), soreSpot('b', '2')]);
    expect([...readable]).toEqual(['a']);
    expect(jira.searches).toEqual(['user: id in (1, 2)']);
  });
  it('asks in batches, not once per row', async () => {
    const many = Array.from({ length: IDS_PER_SEARCH * 2 + 1 }, (_, index) =>
      soreSpot(`s${index}`, String(index + 1)),
    );
    await readableIds(many);
    expect(jira.searches).toHaveLength(3);
  });
  it('asks nothing for nothing', async () => {
    expect((await readableIds([])).size).toBe(0);
    expect(jira.searches).toEqual([]);
  });
  it('fails closed when Jira cannot be asked', async () => {
    jira.visible = new Set(['1']);
    jira.failSearch = true;
    expect(await mayRead(soreSpot('a', '1'))).toBe(false);
  });
  it('never puts anything but a numeric id into the query', async () => {
    await readableIds([soreSpot('a', '1) OR project = SECRET')]);
    expect(jira.searches).toEqual([]);
  });
});
