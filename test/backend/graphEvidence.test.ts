/**
 * The Teamwork Graph also shows the deployment records Sore Spot wrote itself. Read back, such
 * a record is the same deployment, not new evidence: recording it as E2 would put a later row
 * over the pipeline's own report (E6), and its rollback would then be refused.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeDeploymentRequest } from '../../src/shared/bridge/deployment';
import type { ChainItem } from '../../src/shared/views/chain';

const store = vi.hoisted(() => ({
  latest: [] as Array<Record<string, unknown>>,
  recorded: [] as Array<Record<string, unknown>>,
}));

vi.mock('../../src/backend/store/ledger/evidence', () => ({
  latestEvidence: async () => store.latest,
  recordEvidence: async (row: Record<string, unknown>) => {
    store.recorded.push(row);
  },
}));
vi.mock('../../src/backend/services/lifecycle', () => ({ settleForWorkItem: async () => [] }));

const { recordGraphEvidence } = await import('../../src/backend/services/chainEvidence');
const { rollbackRefusal } = await import('../../src/core/pipelineReport');

const REPORTED_AT = '2026-12-17T10:00:00.000Z';
const OWN_RUN = 49943265173;

const followUp = (sequence: number): ChainItem => ({
  workItem: { id: '10006', key: 'WMR-6', title: 'T216140' } as ChainItem['workItem'],
  role: 'follow_up',
  pullRequests: [],
  deployments: [
    {
      name: 'Deployment of WMR-6, reported by GitHub Actions',
      state: 'successful',
      environment: 'production',
      environmentType: 'production',
      // Jira's record is written just after the evidence, so the graph's date is later.
      at: '2026-12-17T10:00:02.000Z',
      sequence,
    },
  ],
});

const soreSpot = { id: 's1', world: 'real' } as never;
const viewer = { accountId: 'a1', name: 'Ada' };

beforeEach(() => {
  store.latest = [
    {
      workItemId: '10006',
      kind: 'E6',
      state: 'successful',
      deploymentSeq: OWN_RUN,
      at: REPORTED_AT,
    },
  ];
  store.recorded = [];
});

describe('recordGraphEvidence', () => {
  it('does not record a pipeline’s own report again as E2, so its rollback still goes', async () => {
    await recordGraphEvidence(soreSpot, [followUp(OWN_RUN)], viewer);
    expect(store.recorded).toEqual([]);
    const rollback = {
      kind: 'deployment',
      state: 'rolled_back',
      rollbackOf: OWN_RUN,
      repository: 'acme/app',
    } as BridgeDeploymentRequest;
    const held = store.latest[0] as { kind: string; state: string; deploymentSeq: number };
    const earlier = { repository: 'acme/app', runId: OWN_RUN };
    expect(rollbackRefusal(held, earlier, rollback)).toBeUndefined();
  });

  it('still records another pipeline’s deployment the graph shows', async () => {
    await recordGraphEvidence(soreSpot, [followUp(7)], viewer);
    expect(store.recorded).toEqual([expect.objectContaining({ kind: 'E2', deploymentSeq: 7 })]);
  });

  it('skips a deployment the graph gives no date for: it would be stored as now', async () => {
    const undated = followUp(7);
    const [deployment] = undated.deployments;
    undated.deployments = [{ ...deployment!, at: undefined }] as ChainItem['deployments'];
    expect(await recordGraphEvidence(soreSpot, [undated], viewer)).toEqual([]);
    expect(store.recorded).toEqual([]);
  });

  it('gives no verdict when a production rollback is undated: an older success does not heal', async () => {
    const item = followUp(7);
    const [success] = item.deployments;
    item.deployments = [
      { ...success!, at: '2026-12-01T10:00:00.000Z' },
      { ...success!, state: 'rolled_back', at: undefined, sequence: 8 },
    ] as ChainItem['deployments'];
    store.latest = [];
    expect(await recordGraphEvidence(soreSpot, [item], viewer)).toEqual([]);
    expect(store.recorded).toEqual([]);
  });

  it('a dated production rollback beside an undated one is still recorded', async () => {
    const item = followUp(7);
    const [success] = item.deployments;
    item.deployments = [
      { ...success!, state: 'rolled_back', at: '2026-12-01T10:00:00.000Z' },
      { ...success!, state: 'rolled_back', at: undefined, sequence: 8 },
    ] as ChainItem['deployments'];
    store.latest = [];
    await recordGraphEvidence(soreSpot, [item], viewer);
    expect(store.recorded).toEqual([expect.objectContaining({ kind: 'E2', state: 'rolled_back' })]);
  });

  it('an undated rollback outside production does not stop a dated production success', async () => {
    const item = followUp(7);
    const [success] = item.deployments;
    item.deployments = [
      success!,
      {
        ...success!,
        state: 'rolled_back',
        at: undefined,
        environment: 'staging',
        environmentType: 'staging',
      },
    ] as ChainItem['deployments'];
    store.latest = [];
    await recordGraphEvidence(soreSpot, [item], viewer);
    expect(store.recorded).toEqual([expect.objectContaining({ kind: 'E2', state: 'successful' })]);
  });
});
