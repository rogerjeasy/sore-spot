/**
 * A sore spot whose approved places name two repositories: no pipeline report heals it alone,
 * nor reports from both. Its owner confirms the fix is live (E4), and a rollback from either
 * still reopens it. A sore spot naming one repository heals on its report, as before.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeDeploymentRequest } from '../../src/shared/bridge/protocol';

const ITEM = {
  id: 'W',
  itemKey: 'DEV-7',
  title: 'Idempotency keys',
  world: 'real',
  statusCategory: 'done',
  declined: false,
  doneAt: '2026-12-01T00:00:00.000Z',
};

const db = vi.hoisted(() => ({
  roles: [] as Array<Record<string, string>>,
  states: new Map<string, string>(),
  evidence: [] as Array<Record<string, unknown>>,
  places: [] as Array<Record<string, string>>,
  healedWith: undefined as string[] | undefined,
}));

vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItemByKey: async (key: string) => (key === ITEM.itemKey ? ITEM : undefined),
  findWorkItems: async (ids: string[]) => (ids.includes(ITEM.id) ? [ITEM] : []),
  saveWorkItem: async () => undefined,
  listRolesOf: async (ids: string[]) => db.roles.filter((role) => ids.includes(role.soreSpotId!)),
  listRolesOfWorkItems: async (ids: string[]) =>
    db.roles.filter((role) => ids.includes(role.workItemId!)),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async (ids: string[]) =>
    ids.map((id) => ({ id, incidentId: `inc-${id}`, world: 'real', state: db.states.get(id) })),
}));
vi.mock('../../src/backend/store/catalogue/cards', () => ({
  // Both sore spots were reviewed by their owners.
  approvedCards: async (ids: string[]) => ids.map((soreSpotId) => ({ soreSpotId })),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    db.places.filter((place) => ids.includes(place.soreSpotId!)),
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  latestEvidence: async (ids: string[]) =>
    db.evidence.filter((row) => ids.includes(row.workItemId as string)).slice(-1),
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
  listDecisions: async () => [],
}));
vi.mock('../../src/backend/services/pipelineRecord', () => ({
  writeDown: async (subject: { item: { id: string } }, request: BridgeDeploymentRequest) => {
    db.evidence.push({
      workItemId: subject.item.id,
      kind: 'E6',
      state: 'successful',
      at: '2026-12-02T00:00:00.000Z',
      readHow: 'Reported by GitHub Actions',
      deploymentSeq: request.pipeline.runId,
    });
  },
  submitToJira: async () => undefined,
}));
vi.mock('../../src/backend/store/ledger/transitions', () => ({
  latestTransition: async () =>
    db.healedWith
      ? {
          state: 'healed',
          evidence: {
            followUps: db.healedWith.map((workItemId) => ({ workItemId, counts: true })),
          },
        }
      : undefined,
  appendTransition: async (next: { soreSpotId: string; state: string }) => {
    db.states.set(next.soreSpotId, next.state);
    return { id: `t-${next.soreSpotId}`, seq: 1, at: 'now', ...next };
  },
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({
    site: { installedAt: '2026-06-01T00:00:00.000Z', hasCodeHost: true, hasDeploymentInfo: true },
    unnamedRepositoryReports: false,
  }),
}));
vi.mock('../../src/backend/store/db', () => ({ nowIso: () => '2026-12-08T00:00:00.000Z' }));
vi.mock('../../src/backend/jira/recordReader', () => ({ readRecords: async () => [] }));
vi.mock('../../src/backend/services/deploymentChanges', () => ({
  noteChangeRecords: async () => undefined,
}));
vi.mock('../../src/backend/services/workItems', () => ({ refreshedRow: (row: unknown) => row }));
vi.mock('../../src/backend/services/healing', () => ({ settleWaiting: async () => undefined }));
vi.mock('../../src/backend/services/acceptanceTerms', () => ({
  readAcceptance: async () => undefined,
  isAcceptanceActive: () => false,
}));

const { receivePipelineDeployment } = await import('../../src/backend/services/pipelineDeployment');
const { settleSoreSpots } = await import('../../src/backend/services/lifecycle');

const report = (repository: string, state: 'successful' | 'rolled_back', runId: number) =>
  receivePipelineDeployment(
    {
      kind: 'deployment',
      repository,
      keys: ['DEV-7'],
      state,
      environment: { name: 'Production', type: 'production' },
      pipeline: { provider: 'GitHub Actions', name: 'workflow Deploy', runId },
    } as BridgeDeploymentRequest,
    { repository, singleRepository: true },
  );

beforeEach(() => {
  db.roles = [
    {
      soreSpotId: 's1',
      workItemId: 'W',
      role: 'follow_up',
      status: 'approved',
      codeStatement: 'unknown',
    },
  ];
  db.places = [
    { soreSpotId: 's1', repository: 'acme/app', status: 'approved' },
    { soreSpotId: 's1', repository: 'acme/billing', status: 'approved' },
  ];
  db.states = new Map([['s1', 'open']]);
  db.evidence = [];
  db.healedWith = undefined;
});

describe('a sore spot spanning two repositories', () => {
  it('a report from one of them heals nothing', async () => {
    await report('acme/app', 'successful', 77);
    expect(db.states.get('s1')).toBe('open');
  });

  it('reports from both heal nothing either: its owner confirms the fix is live', async () => {
    await report('acme/app', 'successful', 77);
    await report('acme/billing', 'successful', 78);
    expect(db.states.get('s1')).toBe('open');
    db.evidence.push({
      workItemId: 'W',
      kind: 'E4',
      state: 'successful',
      at: '2026-12-03T00:00:00.000Z',
      readHow: 'Confirmed live by Ines',
    });
    await settleSoreSpots(['s1'], { cause: 'lifecycle' });
    expect(db.states.get('s1')).toBe('healed');
  });

  it('a rollback from either still reopens it', async () => {
    db.states.set('s1', 'healed');
    db.healedWith = ['W'];
    db.evidence.push({
      workItemId: 'W',
      kind: 'E6',
      state: 'rolled_back',
      at: '2026-12-03T00:00:00.000Z',
      readHow: 'Rolled back by GitHub Actions',
    });
    await settleSoreSpots(['s1'], { cause: 'rollback' });
    expect(db.states.get('s1')).toBe('open');
  });

  it('one follow-up of two sore spots, each naming one repository, heals neither alone', async () => {
    db.roles.push({
      soreSpotId: 's2',
      workItemId: 'W',
      role: 'follow_up',
      status: 'approved',
      codeStatement: 'unknown',
    });
    db.places = [
      { soreSpotId: 's1', repository: 'acme/app', status: 'approved' },
      { soreSpotId: 's2', repository: 'acme/billing', status: 'approved' },
    ];
    db.states.set('s2', 'open');
    db.evidence.push({
      workItemId: 'W',
      kind: 'E6',
      state: 'successful',
      at: '2026-12-02T00:00:00.000Z',
      readHow: 'Reported by GitHub Actions',
    });
    await settleSoreSpots(['s1'], { cause: 'lifecycle' });
    await settleSoreSpots(['s2'], { cause: 'lifecycle' });
    expect(db.states.get('s1')).toBe('open');
    expect(db.states.get('s2')).toBe('open');
  });

  it('a sore spot naming one repository heals on its report, as before', async () => {
    db.places = db.places.slice(0, 1);
    await report('acme/app', 'successful', 77);
    expect(db.states.get('s1')).toBe('healed');
  });
});
