/**
 * A pipeline's deployment, through the bridge: recorded for an approved follow-up of a sore
 * spot, to production only, from its own repository, once per run, and labelled as the
 * pipeline's report; a rollback only of its own report. Then the ordinary rule decides. The
 * store, Jira and the rule are replaced; each test sets up what they hold.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeDeploymentRequest } from '../../src/shared/bridge/protocol';

const state = vi.hoisted(() => ({
  items: new Map<string, { id: string; itemKey: string; world: string; doneAt?: string }>(),
  roles: new Map<string, Array<{ role: string; soreSpotId: string; status?: string }>>(),
  places: [] as Array<{ soreSpotId: string; repository?: string; status: string }>,
  latest: new Map<string, unknown>(),
  ledger: [] as Array<{ kind: string; detail?: unknown }>,
  decisions: [] as Array<{ kind: string; reason?: string; byName?: string; soreSpotId?: string }>,
  evidence: [] as Array<Record<string, unknown>>,
  changes: [] as Array<{ effect: { record: Record<string, unknown> }; cause: string }>,
  settled: [] as Array<{ id: string; cause: string }>,
  queued: [] as unknown[],
  allowUnnamed: false,
}));
vi.mock('../../src/backend/jobs/queue', () => ({
  enqueue: async (job: unknown) => void state.queued.push(job),
}));

vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItemByKey: async (key: string) => state.items.get(key),
  listRolesOfWorkItems: async ([id]: string[]) => state.roles.get(id ?? '') ?? [],
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async (ids: string[]) => ids.map((id) => ({ id, world: 'real' })),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    state.places.filter((place) => ids.includes(place.soreSpotId)),
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
  listDecisions: async () => state.ledger,
  recordDecision: async (decision: { kind: string; reason?: string }) => {
    state.decisions.push(decision);
    return { id: 'd1', ...decision };
  },
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  latestEvidence: async ([id]: string[]) => {
    const held = state.latest.get(id ?? '');
    return held ? [held] : [];
  },
  recordEvidence: async (row: Record<string, unknown>) => {
    state.evidence.push(row);
    return row;
  },
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({
    site: { baseUrl: 'https://acme.atlassian.net' },
    unnamedRepositoryReports: state.allowUnnamed,
  }),
}));
vi.mock('../../src/backend/writer/effects', () => ({
  requestChange: async (effect: { record: Record<string, unknown> }, cause: string) => {
    state.changes.push({ effect, cause });
  },
}));
vi.mock('../../src/backend/services/lifecycle', () => ({
  settleForWorkItem: async (id: string, cause: string) => {
    state.settled.push({ id, cause });
    return [{ soreSpotId: 's1', state: 'healed', changed: true }];
  },
}));

/** A pairing for exactly acme/app. */
const SCOPED = { repository: 'acme/app', singleRepository: true };
const { receivePipelineDeployment } = await import('../../src/backend/services/pipelineDeployment');
const { reportLine, historyLine } = await import('../../src/backend/services/pipelineRecord');

const REQUEST: BridgeDeploymentRequest = {
  kind: 'deployment',
  repository: 'acme/app',
  keys: ['FERN-15'],
  state: 'successful',
  environment: { name: 'Production', type: 'production' },
  pipeline: {
    provider: 'GitHub Actions',
    name: 'workflow Deploy',
    runId: 9_876_543_210,
    runNumber: 42,
    link: 'https://github.com/acme/app/actions/runs/9876543210',
  },
  commit: 'abcdef1234567890',
};

const ROLLBACK: BridgeDeploymentRequest = {
  ...REQUEST,
  state: 'rolled_back',
  pipeline: { ...REQUEST.pipeline, runId: 9_876_543_299, runNumber: 43 },
  rollbackOf: 9_876_543_210,
};

/** What the ledger holds once this pipeline has reported REQUEST's run. */
function reportedBefore(repository = 'acme/app') {
  state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 9_876_543_210 });
  state.ledger = [
    {
      kind: 'pipeline_deployment',
      detail: { followUpId: '10015', repository, pipeline: { runId: 9_876_543_210 } },
    },
  ];
}

beforeEach(() => {
  state.items = new Map([
    ['FERN-15', { id: '10015', itemKey: 'FERN-15', world: 'real' }],
    ['FERN-99', { id: '10099', itemKey: 'FERN-99', world: 'real' }],
  ]);
  state.roles = new Map([['10015', [{ role: 'follow_up', soreSpotId: 's1', status: 'approved' }]]]);
  state.places = [{ soreSpotId: 's1', repository: 'acme/app', status: 'approved' }];
  state.latest = new Map();
  state.ledger = [];
  state.decisions = [];
  state.evidence = [];
  state.changes = [];
  state.settled = [];
  state.queued = [];
  state.allowUnnamed = false;
});

describe('the words: the pipeline and its run, never a person', () => {
  it('names the pipeline, the repository, the workflow and the run people see', () => {
    expect(reportLine(REQUEST)).toBe('Reported by GitHub Actions, acme/app workflow Deploy run 42');
    expect(reportLine(ROLLBACK)).toBe(
      'Rollback reported by GitHub Actions, acme/app workflow Deploy run 43',
    );
  });
  it('the history adds where it went, the commit and the run’s link', () => {
    expect(historyLine(REQUEST, 'FERN-15')).toBe(
      'FERN-15: Reported by GitHub Actions, acme/app workflow Deploy run 42, to Production, commit abcdef123456. https://github.com/acme/app/actions/runs/9876543210',
    );
    expect(historyLine(ROLLBACK, 'FERN-15')).toMatch(
      /, taking back the deployment of run 9876543210\./,
    );
  });
});

describe('receivePipelineDeployment', () => {
  it('records a follow-up’s deployment as E6, in Jira under the pipeline’s name, then settles', async () => {
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply).toEqual({
      kind: 'deployment',
      followUps: 1,
      recorded: 1,
      already: 0,
      refused: 0,
      changed: 1,
      notes: [],
    });
    expect(state.evidence).toEqual([
      expect.objectContaining({
        workItemId: '10015',
        kind: 'E6',
        state: 'successful',
        readHow: 'Reported by GitHub Actions, acme/app workflow Deploy run 42',
        deploymentSeq: 9_876_543_210,
      }),
    ]);
    expect(state.evidence[0]).not.toHaveProperty('byAccountId');
    expect(state.decisions).toEqual([
      expect.objectContaining({ kind: 'pipeline_deployment', soreSpotId: 's1' }),
    ]);
    expect(state.decisions[0]?.byName).toBeUndefined();
    const { effect, cause } = state.changes[0] ?? { effect: { record: {} }, cause: '' };
    expect(cause).toBe('pipeline:9876543210:successful');
    expect(effect.record).toMatchObject({
      issueKey: 'FERN-15',
      sequence: 9_876_543_210,
      reported: {
        provider: 'GitHub Actions',
        pipeline: 'acme/app workflow Deploy',
        link: 'https://github.com/acme/app/actions/runs/9876543210',
        environment: 'Production',
      },
    });
    expect(state.settled).toEqual([{ id: '10015', cause: 'lifecycle' }]);
  });
  it('records nothing for an environment that is not production', async () => {
    const reply = await receivePipelineDeployment(
      {
        ...REQUEST,
        environment: { name: 'staging-eu', type: 'staging' },
      },
      SCOPED,
    );
    expect(reply.recorded).toBe(0);
    expect(reply.notes[0]).toMatch(/Only a deployment to production can heal/);
    expect(state.evidence).toHaveLength(0);
    expect(state.changes).toHaveLength(0);
  });
  it('records nothing for work items that are not follow-ups of a sore spot', async () => {
    const reply = await receivePipelineDeployment(
      { ...REQUEST, keys: ['FERN-99', 'NOPE-1'] },
      SCOPED,
    );
    expect(reply).toMatchObject({ followUps: 0, recorded: 0 });
    expect(reply.notes).toEqual([
      'None of FERN-99, NOPE-1 is an approved follow-up of a sore spot, so nothing was recorded.',
    ]);
    expect(state.evidence).toHaveLength(0);
  });
  it('a possible follow-up, not yet confirmed by the owner, is not a pipeline’s to heal', async () => {
    state.roles.set('10015', [{ role: 'possible', soreSpotId: 's1', status: 'proposed' }]);
    expect(await receivePipelineDeployment(REQUEST, SCOPED)).toMatchObject({
      followUps: 0,
      recorded: 0,
    });
    expect(state.settled).toHaveLength(0);
  });
  it('a follow-up the marking rule proposed, and no owner approved, is not a pipeline’s to heal', async () => {
    state.roles.set('10015', [{ role: 'follow_up', soreSpotId: 's1', status: 'proposed' }]);
    expect(await receivePipelineDeployment(REQUEST, SCOPED)).toMatchObject({
      followUps: 0,
      recorded: 0,
    });
    expect(state.evidence).toHaveLength(0);
    expect(state.settled).toHaveLength(0);
  });
  it('refuses a report from another repository than the sore spot names, and settles nothing', async () => {
    state.places = [{ soreSpotId: 's1', repository: 'acme/billing', status: 'approved' }];
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply).toMatchObject({ followUps: 1, recorded: 0, refused: 1 });
    expect(reply.notes).toEqual([
      "FERN-15: a sore spot it follows up names another repository than acme/app, so this pipeline's report was refused.",
    ]);
    expect(state.evidence).toHaveLength(0);
    expect(state.changes).toHaveLength(0);
    expect(state.settled).toHaveLength(0);
  });
  it('takes a report for a sore spot that names no repository where an admin allowed it, and keeps the repository', async () => {
    state.places = [{ soreSpotId: 's1', status: 'approved' }];
    state.allowUnnamed = true;
    expect((await receivePipelineDeployment(REQUEST, SCOPED)).recorded).toBe(1);
    expect(state.decisions[0]?.reason).toMatch(/acme\/app workflow Deploy/);
  });
  it('the site-wide secret may not heal a sore spot that names no repository either', async () => {
    state.places = [{ soreSpotId: 's1', status: 'approved' }];
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply).toMatchObject({ followUps: 1, recorded: 0, refused: 1 });
    expect(state.settled).toHaveLength(0);
  });
  it('a scoped pairing may not heal a sore spot that names no repository', async () => {
    state.places = [{ soreSpotId: 's1', status: 'approved' }];
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply).toMatchObject({ followUps: 1, recorded: 0, refused: 1 });
    expect(reply.notes[0]).toMatch(/names no repository, so acme\/app's pipeline cannot say/);
    expect(state.evidence).toHaveLength(0);
    expect(state.settled).toHaveLength(0);
  });
  it('unless a Jira admin allowed it', async () => {
    state.places = [{ soreSpotId: 's1', status: 'approved' }];
    state.allowUnnamed = true;
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply.recorded).toBe(1);
  });
  it('a place naming its repository by name alone is healed only by a pairing for that one repository', async () => {
    state.places = [{ soreSpotId: 's1', repository: 'app', status: 'approved' }];
    const shared = await receivePipelineDeployment(REQUEST, { ...SCOPED, singleRepository: false });
    expect(shared).toMatchObject({ followUps: 1, recorded: 0, refused: 1 });
    expect(state.settled).toHaveLength(0);
    expect((await receivePipelineDeployment(REQUEST, SCOPED)).recorded).toBe(1);
  });
  it('a scoped pairing still heals a sore spot that names its repository', async () => {
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply.recorded).toBe(1);
  });
  it('records the same run once: a retry writes nothing', async () => {
    reportedBefore();
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply).toMatchObject({ followUps: 1, recorded: 0, already: 1 });
    expect(state.evidence).toHaveLength(0);
    expect(state.decisions).toHaveLength(0);
    expect(state.settled).toHaveLength(0);
  });
  it('a retry after a run that died part way still settles, and asks for Jira’s record again', async () => {
    reportedBefore();
    await receivePipelineDeployment(REQUEST, SCOPED);
    // Settling and the Jira record are both safe to repeat: the settle is queued, not skipped
    // until the daily sweep, and the record goes under the same key as the first time.
    expect(state.queued).toEqual([{ type: 'settle', cause: 'lifecycle', workItemIds: ['10015'] }]);
    expect(state.changes.map((change) => change.cause)).toEqual(['pipeline:9876543210:successful']);
  });
  it('the Jira record of a retry is rebuilt from what was written down, not from the retry', async () => {
    reportedBefore();
    state.ledger = [
      {
        kind: 'pipeline_deployment',
        detail: {
          followUpId: '10015',
          repository: 'acme/app',
          pipeline: REQUEST.pipeline,
          environment: REQUEST.environment,
        },
      },
    ];
    const retry = {
      ...REQUEST,
      pipeline: { ...REQUEST.pipeline, name: 'workflow Something else' },
    };
    await receivePipelineDeployment(retry, SCOPED);
    const record = state.changes[0]?.effect.record as { reported?: { pipeline?: string } };
    expect(record.reported?.pipeline).toBe('acme/app workflow Deploy');
  });
  it('a retry of the same run from another repository is refused, and settles nothing', async () => {
    reportedBefore('acme/app');
    const reply = await receivePipelineDeployment(
      { ...REQUEST, repository: 'acme/web' },
      { repository: 'acme/web', singleRepository: true },
    );
    expect(reply).toMatchObject({ followUps: 1, already: 0, refused: 1 });
    expect(state.queued).toEqual([]);
    expect(state.changes).toEqual([]);
  });
  it('a retry from another repository is refused even where the sore spot names none', async () => {
    reportedBefore('acme/app');
    state.places = [];
    state.allowUnnamed = true;
    const reply = await receivePipelineDeployment(
      { ...REQUEST, repository: 'acme/web' },
      { repository: 'acme/web', singleRepository: true },
    );
    expect(reply).toMatchObject({ followUps: 1, already: 0, refused: 1 });
    expect(reply.notes.join(' ')).toMatch(/reported from another repository/);
    expect(state.queued).toEqual([]);
    expect(state.changes).toEqual([]);
  });
  it('a retried rollback still settles, as a rollback', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'rolled_back', deploymentSeq: 9_876_543_210 });
    state.ledger = [
      {
        kind: 'pipeline_rollback',
        detail: { followUpId: '10015', repository: 'acme/app', pipeline: ROLLBACK.pipeline },
      },
    ];
    const reply = await receivePipelineDeployment(ROLLBACK, SCOPED);
    expect(reply).toMatchObject({ already: 1, refused: 0 });
    expect(state.queued).toEqual([{ type: 'settle', cause: 'rollback', workItemIds: ['10015'] }]);
  });
  it('a later run is a new deployment', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 1 });
    expect((await receivePipelineDeployment(REQUEST, SCOPED)).recorded).toBe(1);
  });
  it('a rollback takes back its own report of that run, and settles as a rollback', async () => {
    reportedBefore();
    const reply = await receivePipelineDeployment(ROLLBACK, SCOPED);
    expect(reply.recorded).toBe(1);
    expect(state.decisions[0]?.kind).toBe('pipeline_rollback');
    expect(state.evidence[0]).toMatchObject({
      kind: 'E6',
      state: 'rolled_back',
      deploymentSeq: 9_876_543_210,
    });
    expect(state.changes[0]?.effect.record).toMatchObject({
      state: 'rolled_back',
      sequence: 9_876_543_210,
    });
    expect(state.settled).toEqual([{ id: '10015', cause: 'rollback' }]);
  });
  describe('a rollback that names no run: a revert the Action found', () => {
    const REVERT: BridgeDeploymentRequest = {
      ...ROLLBACK,
      rollbackOf: undefined,
      pipeline: { ...REQUEST.pipeline, runId: 9_876_543_300, runNumber: 44 },
    };
    it('takes back this repository’s latest report of the follow-up, and reopens', async () => {
      reportedBefore();
      state.ledger.unshift({
        kind: 'pipeline_deployment',
        detail: { followUpId: '10015', repository: 'acme/app', pipeline: { runId: 1 } },
      });
      const reply = await receivePipelineDeployment(REVERT, SCOPED);
      expect(reply).toMatchObject({ recorded: 1, refused: 0, changed: 1 });
      expect(state.evidence[0]).toMatchObject({
        kind: 'E6',
        state: 'rolled_back',
        deploymentSeq: 9_876_543_210,
      });
      expect(state.decisions[0]).toMatchObject({ kind: 'pipeline_rollback' });
      expect(state.decisions[0]?.reason).toMatch(/taking back the deployment of run 9876543210/);
      expect(state.settled).toEqual([{ id: '10015', cause: 'rollback' }]);
    });
    it('a report of another follow-up or another repository is not one to take back', async () => {
      state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 5 });
      state.ledger = [
        {
          kind: 'pipeline_deployment',
          detail: { followUpId: '10099', repository: 'acme/app', pipeline: { runId: 5 } },
        },
        {
          kind: 'pipeline_deployment',
          detail: { followUpId: '10015', repository: 'acme/other', pipeline: { runId: 5 } },
        },
      ];
      const reply = await receivePipelineDeployment(REVERT, SCOPED);
      expect(reply).toMatchObject({ recorded: 0, refused: 1 });
      expect(reply.notes[0]).toBe(
        'FERN-15: no deployment from acme/app is on record for it, so its rollback was refused.',
      );
      expect(state.settled).toHaveLength(0);
    });
    it('a later deployment on record, not this pipeline’s, keeps it healed', async () => {
      reportedBefore();
      state.latest.set('10015', { kind: 'E3', state: 'successful', deploymentSeq: 7 });
      const reply = await receivePipelineDeployment(REVERT, SCOPED);
      expect(reply).toMatchObject({ recorded: 0, refused: 1 });
      expect(state.evidence).toHaveLength(0);
    });
    it('sent again, it is already on record and settles again', async () => {
      reportedBefore();
      state.latest.set('10015', { kind: 'E6', state: 'rolled_back', deploymentSeq: 9_876_543_210 });
      state.ledger.push({
        kind: 'pipeline_rollback',
        detail: { followUpId: '10015', repository: 'acme/app', pipeline: REVERT.pipeline },
      });
      const reply = await receivePipelineDeployment(REVERT, SCOPED);
      expect(reply).toMatchObject({ already: 1, refused: 0 });
      expect(state.queued).toEqual([{ type: 'settle', cause: 'rollback', workItemIds: ['10015'] }]);
    });
  });
  it.each([
    ['no deployment on record', () => undefined],
    [
      'a hand-made deployment',
      () => state.latest.set('10015', { kind: 'E3', state: 'successful', deploymentSeq: 7 }),
    ],
    ['the same run reported from another repository', () => reportedBefore('acme/other')],
    [
      'another run of this pipeline',
      () => {
        reportedBefore();
        state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 5 });
      },
    ],
  ])('refuses a rollback of %s, and settles nothing', async (_label, arrange) => {
    arrange();
    const reply = await receivePipelineDeployment(ROLLBACK, SCOPED);
    expect(reply).toMatchObject({ recorded: 0, refused: 1 });
    expect(reply.notes[0]).toMatch(/^FERN-15: .*so its rollback was refused\.$/);
    expect(state.evidence).toHaveLength(0);
    expect(state.changes).toHaveLength(0);
    expect(state.settled).toHaveLength(0);
  });
});

describe('a sore spot whose places span two repositories', () => {
  const WEB: BridgeDeploymentRequest = {
    ...REQUEST,
    repository: 'acme/web',
    pipeline: { ...REQUEST.pipeline, runId: 555, runNumber: 7 },
  };
  const WEB_PAIRING = { repository: 'acme/web', singleRepository: true };

  beforeEach(() => {
    state.places = [
      { soreSpotId: 's1', repository: 'acme/app', status: 'approved' },
      { soreSpotId: 's1', repository: 'acme/other', status: 'proposed' },
      { soreSpotId: 's1', repository: 'acme/web', status: 'approved' },
    ];
  });

  it('one repository’s report is partial: it heals nothing and writes nothing to Jira', async () => {
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply.recorded).toBe(1);
    expect(state.evidence).toEqual([
      expect.objectContaining({ kind: 'E6', state: 'unclear', deploymentSeq: 9_876_543_210 }),
    ]);
    expect(String(state.evidence[0]?.readHow)).toContain('another repository');
    expect(String(state.evidence[0]?.readHow)).not.toContain('acme/web');
    expect(state.changes).toEqual([]);
    expect(state.decisions).toEqual([
      expect.objectContaining({
        kind: 'pipeline_deployment',
        detail: expect.objectContaining({ repository: 'acme/app', singleRepository: true }),
      }),
    ]);
  });

  it('the other repository’s report completes it: it heals, and goes to Jira', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'unclear', deploymentSeq: 9_876_543_210 });
    state.ledger = [
      {
        kind: 'pipeline_deployment',
        at: '2026-12-17T09:00:00.000Z',
        detail: {
          followUpId: '10015',
          repository: 'acme/app',
          singleRepository: true,
          pipeline: { runId: 9_876_543_210 },
        },
      } as never,
    ];
    await receivePipelineDeployment(WEB, WEB_PAIRING);
    expect(state.evidence).toEqual([
      expect.objectContaining({ kind: 'E6', state: 'successful', deploymentSeq: 555 }),
    ]);
    expect(state.changes).toHaveLength(1);
  });

  it('a repository whose latest report was rolled back is still awaited', async () => {
    state.ledger = [
      {
        kind: 'pipeline_deployment',
        at: '2026-12-17T09:00:00.000Z',
        detail: { followUpId: '10015', repository: 'acme/app', pipeline: { runId: 1 } },
      },
      {
        kind: 'pipeline_rollback',
        at: '2026-12-17T10:00:00.000Z',
        detail: { followUpId: '10015', repository: 'acme/app', pipeline: { runId: 2 } },
      },
    ] as never;
    await receivePipelineDeployment(WEB, WEB_PAIRING);
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E6', state: 'unclear' })]);
  });

  it('a partial report can be rolled back by its own pipeline', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'unclear', deploymentSeq: 9_876_543_210 });
    state.ledger = [
      {
        kind: 'pipeline_deployment',
        detail: { followUpId: '10015', repository: 'acme/app', pipeline: { runId: 9_876_543_210 } },
      },
    ];
    const reply = await receivePipelineDeployment(ROLLBACK, SCOPED);
    expect(reply.refused).toBe(0);
    expect(state.evidence).toEqual([expect.objectContaining({ state: 'rolled_back' })]);
  });

  it('a retry of a partial report is already on record, and is not sent to Jira', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'unclear', deploymentSeq: 9_876_543_210 });
    state.ledger = [
      {
        kind: 'pipeline_deployment',
        detail: { followUpId: '10015', repository: 'acme/app', pipeline: { runId: 9_876_543_210 } },
      },
    ];
    const reply = await receivePipelineDeployment(REQUEST, SCOPED);
    expect(reply.already).toBe(1);
    expect(state.evidence).toEqual([]);
    expect(state.changes).toEqual([]);
  });

  const reported = (repository: string, runId: number, at: string) => ({
    kind: 'pipeline_deployment',
    at,
    detail: { followUpId: '10015', repository, singleRepository: true, pipeline: { runId } },
  });

  it('repository 1 rolls back after repository 2 has reported: the rollback is taken', async () => {
    state.ledger = [
      reported('acme/app', 9_876_543_210, '2026-12-17T09:00:00.000Z'),
      reported('acme/web', 555, '2026-12-17T10:00:00.000Z'),
    ] as never;
    state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 555 });
    const reply = await receivePipelineDeployment(ROLLBACK, SCOPED);
    expect(reply.refused).toBe(0);
    expect(state.evidence).toEqual([
      expect.objectContaining({ kind: 'E6', state: 'rolled_back', deploymentSeq: 9_876_543_210 }),
    ]);
    expect(state.decisions).toEqual([expect.objectContaining({ kind: 'pipeline_rollback' })]);
  });

  it('with three repositories, the first one’s rollback is taken after both others reported', async () => {
    state.places.push({ soreSpotId: 's1', repository: 'acme/api', status: 'approved' });
    state.ledger = [
      reported('acme/app', 9_876_543_210, '2026-12-17T09:00:00.000Z'),
      reported('acme/web', 555, '2026-12-17T10:00:00.000Z'),
      reported('acme/api', 777, '2026-12-17T11:00:00.000Z'),
    ] as never;
    state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 777 });
    const reply = await receivePipelineDeployment(ROLLBACK, SCOPED);
    expect(reply.refused).toBe(0);
    expect(state.evidence).toEqual([expect.objectContaining({ state: 'rolled_back' })]);
  });

  it('a rollback of an older run than the repository’s latest is still refused', async () => {
    state.ledger = [
      reported('acme/app', 9_876_543_210, '2026-12-17T09:00:00.000Z'),
      reported('acme/app', 9_876_543_300, '2026-12-17T09:30:00.000Z'),
      reported('acme/web', 555, '2026-12-17T10:00:00.000Z'),
    ] as never;
    state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 555 });
    expect((await receivePipelineDeployment(ROLLBACK, SCOPED)).refused).toBe(1);
  });

  it('a report more than 7 days before Done covers nothing: the other is partial', async () => {
    state.items.set('FERN-15', {
      id: '10015',
      itemKey: 'FERN-15',
      world: 'real',
      doneAt: '2026-12-20T00:00:00.000Z',
    });
    state.ledger = [reported('acme/app', 1, '2026-12-01T09:00:00.000Z')] as never;
    await receivePipelineDeployment(WEB, WEB_PAIRING);
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E6', state: 'unclear' })]);
  });
});
