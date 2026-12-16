/**
 * A pipeline's deployment, through the bridge: recorded for a follow-up of a sore spot, to
 * production only, once per run, labelled as the pipeline's report, and then the ordinary rule
 * decides. The store, Jira and the rule are replaced; each test sets up what they hold.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeDeploymentRequest } from '../../src/shared/bridge/protocol';

const state = vi.hoisted(() => ({
  items: new Map<string, { id: string; itemKey: string; world: string }>(),
  roles: new Map<string, Array<{ role: string; soreSpotId: string }>>(),
  latest: new Map<string, unknown>(),
  decisions: [] as Array<{ kind: string; reason?: string; byName?: string }>,
  evidence: [] as Array<Record<string, unknown>>,
  changes: [] as Array<{ effect: { record: Record<string, unknown> }; cause: string }>,
  settled: [] as Array<{ id: string; cause: string }>,
}));

vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItemByKey: async (key: string) => state.items.get(key),
  listRolesOfWorkItems: async ([id]: string[]) => state.roles.get(id ?? '') ?? [],
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async (ids: string[]) => ids.map((id) => ({ id, world: 'real' })),
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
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
  readSettings: async () => ({ site: { baseUrl: 'https://acme.atlassian.net' } }),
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

const { receivePipelineDeployment, reportLine, historyLine } =
  await import('../../src/backend/services/pipelineDeployment');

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

beforeEach(() => {
  state.items = new Map([
    ['FERN-15', { id: '10015', itemKey: 'FERN-15', world: 'real' }],
    ['FERN-99', { id: '10099', itemKey: 'FERN-99', world: 'real' }],
  ]);
  state.roles = new Map([['10015', [{ role: 'follow_up', soreSpotId: 's1' }]]]);
  state.latest = new Map();
  state.decisions = [];
  state.evidence = [];
  state.changes = [];
  state.settled = [];
});

describe('the words: the pipeline and its run, never a person', () => {
  it('names the pipeline, the repository, the workflow and the run people see', () => {
    expect(reportLine(REQUEST)).toBe('Reported by GitHub Actions, acme/app workflow Deploy run 42');
    expect(reportLine({ ...REQUEST, state: 'rolled_back' })).toBe(
      'Rollback reported by GitHub Actions, acme/app workflow Deploy run 42',
    );
  });
  it('the history adds where it went, the commit and the run’s link', () => {
    expect(historyLine(REQUEST, 'FERN-15')).toBe(
      'FERN-15: Reported by GitHub Actions, acme/app workflow Deploy run 42, to Production, commit abcdef123456. https://github.com/acme/app/actions/runs/9876543210',
    );
  });
  it('with no run number, the run’s id stands in', () => {
    const request = { ...REQUEST, pipeline: { ...REQUEST.pipeline, runNumber: undefined } };
    expect(reportLine(request)).toMatch(/run 9876543210$/);
  });
});

describe('receivePipelineDeployment', () => {
  it('records a follow-up’s deployment as E6, in Jira under the pipeline’s name, then settles', async () => {
    const reply = await receivePipelineDeployment(REQUEST);
    expect(reply).toEqual({
      kind: 'deployment',
      followUps: 1,
      recorded: 1,
      already: 0,
      changed: 1,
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
    const reply = await receivePipelineDeployment({
      ...REQUEST,
      environment: { name: 'staging-eu', type: 'staging' },
    });
    expect(reply.recorded).toBe(0);
    expect(reply.note).toMatch(/Only a deployment to production can heal/);
    expect(state.evidence).toHaveLength(0);
    expect(state.changes).toHaveLength(0);
  });
  it('records nothing for work items that are not follow-ups of a sore spot', async () => {
    const reply = await receivePipelineDeployment({ ...REQUEST, keys: ['FERN-99', 'NOPE-1'] });
    expect(reply).toMatchObject({ followUps: 0, recorded: 0 });
    expect(reply.note).toBe(
      'None of FERN-99, NOPE-1 is a follow-up of a sore spot, so nothing was recorded.',
    );
    expect(state.evidence).toHaveLength(0);
  });
  it('records the same run once: a retry writes nothing', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 9_876_543_210 });
    const reply = await receivePipelineDeployment(REQUEST);
    expect(reply).toMatchObject({ followUps: 1, recorded: 0, already: 1 });
    expect(state.evidence).toHaveLength(0);
    expect(state.settled).toHaveLength(0);
  });
  it('a later run is a new deployment', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 1 });
    expect((await receivePipelineDeployment(REQUEST)).recorded).toBe(1);
  });
  it('a rollback takes back a deployment on record, and settles as a rollback', async () => {
    state.latest.set('10015', { kind: 'E6', state: 'successful', deploymentSeq: 1 });
    const reply = await receivePipelineDeployment({ ...REQUEST, state: 'rolled_back' });
    expect(reply.recorded).toBe(1);
    expect(state.decisions[0]?.kind).toBe('pipeline_rollback');
    expect(state.evidence[0]).toMatchObject({ kind: 'E6', state: 'rolled_back' });
    expect(state.settled).toEqual([{ id: '10015', cause: 'rollback' }]);
  });
  it('a rollback with no deployment on record records nothing', async () => {
    const reply = await receivePipelineDeployment({ ...REQUEST, state: 'rolled_back' });
    expect(reply).toMatchObject({ followUps: 1, recorded: 0 });
    expect(state.evidence).toHaveLength(0);
  });
  it('a possible follow-up, not yet reviewed, counts as one', async () => {
    state.roles.set('10015', [{ role: 'possible', soreSpotId: 's1' }]);
    expect((await receivePipelineDeployment(REQUEST)).recorded).toBe(1);
  });
});
