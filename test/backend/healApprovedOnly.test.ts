/**
 * One work item, an approved follow-up of s1 (acme/app) and a follow-up of s2 (acme/billing)
 * that the marking rule proposed and no owner approved. A pipeline's production deployment of
 * it heals s1 only, and a later settle, as the pulse runs it, still leaves s2 open: the evidence
 * is kept per work item, and only an approved role lets it count towards a healing.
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
}));

vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItemByKey: async (key: string) => (key === ITEM.itemKey ? ITEM : undefined),
  findWorkItems: async (ids: string[]) => (ids.includes(ITEM.id) ? [ITEM] : []),
  saveWorkItem: async () => undefined,
  listRolesOf: async (ids: string[]) => db.roles.filter((role) => ids.includes(role.soreSpotId!)),
  listRolesOfWorkItems: async (ids: string[]) =>
    db.roles.filter((role) => ids.includes(role.workItemId!)),
  noteCodeChange: async (soreSpotId: string, workItemId: string, at: string) => {
    for (const role of db.roles)
      if (role.soreSpotId === soreSpotId && role.workItemId === workItemId) role.codeChangedAt = at;
    return 1;
  },
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async () => [],
  findSoreSpots: async (ids: string[]) =>
    ids.map((id) => ({ id, incidentId: `inc-${id}`, world: 'real', state: db.states.get(id) })),
}));
vi.mock('../../src/backend/store/catalogue/cards', () => ({
  // Both sore spots were reviewed by their owners.
  approvedCards: async (ids: string[]) => ids.map((soreSpotId) => ({ soreSpotId })),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    [
      { soreSpotId: 's1', repository: 'acme/app', status: 'approved' },
      { soreSpotId: 's2', repository: 'acme/billing', status: 'approved' },
    ].filter((place) => ids.includes(place.soreSpotId)),
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  latestEvidence: async (ids: string[]) =>
    db.evidence.filter((row) => ids.includes(row.workItemId as string)).slice(-1),
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
  listDecisions: async () => [],
  recordDecision: async () => ({}),
}));
vi.mock('../../src/backend/writer/effects', () => ({ requestChange: async () => undefined }));
vi.mock('../../src/backend/services/fixFiles', () => ({
  MAX_FILES: 50,
  proposeFiles: async () => ({ added: [], known: [], silent: [] }),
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
  latestTransition: async () => undefined,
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
const { receivePullRequestFiles } = await import('../../src/backend/services/pullRequestFiles');

const REPORT: BridgeDeploymentRequest = {
  kind: 'deployment',
  repository: 'acme/app',
  keys: ['DEV-7'],
  state: 'successful',
  environment: { name: 'Production', type: 'production' },
  pipeline: { provider: 'GitHub Actions', name: 'workflow Deploy', runId: 77 },
};

beforeEach(() => {
  db.roles = [
    {
      soreSpotId: 's1',
      workItemId: 'W',
      role: 'follow_up',
      status: 'approved',
      codeStatement: 'unknown',
    },
    {
      soreSpotId: 's2',
      workItemId: 'W',
      role: 'follow_up',
      status: 'proposed',
      codeStatement: 'unknown',
    },
  ];
  db.states = new Map([
    ['s1', 'open'],
    ['s2', 'open'],
  ]);
  db.evidence = [];
});

describe('a deployment heals only where the follow-up is approved', () => {
  it('heals s1, and leaves s2 open, now and at a later settle', async () => {
    const reply = await receivePipelineDeployment(REPORT);
    expect(reply).toMatchObject({ followUps: 1, recorded: 1, refused: 0 });
    expect(db.states.get('s1')).toBe('healed');
    expect(db.states.get('s2')).toBe('open');
    await settleSoreSpots(['s1', 's2'], { cause: 'lifecycle', keepGoing: true });
    expect(db.states.get('s2')).toBe('open');
  });
  it('s2 heals once its owner approves the follow-up', async () => {
    await receivePipelineDeployment(REPORT);
    db.roles = db.roles.map((role) => ({ ...role, status: 'approved' }));
    await settleSoreSpots(['s2'], { cause: 'review' });
    expect(db.states.get('s2')).toBe('healed');
  });
});

describe('a pull request merged while the follow-up was only possible', () => {
  const DEPLOYED_BEFORE = {
    workItemId: 'W',
    kind: 'E1',
    state: 'successful',
    at: '2026-12-02T00:00:00.000Z',
    readHow: "Jira's deployment search",
  };
  const merged = {
    kind: 'fix_files' as const,
    repository: 'acme/app',
    pullRequestId: 5,
    title: 'DEV-7 the real fix',
    keys: ['DEV-7'],
    paths: [],
  };
  const approve = () => {
    db.roles = db.roles.map((role) => ({ ...role, role: 'follow_up', status: 'approved' }));
  };

  beforeEach(() => {
    db.roles = [
      {
        soreSpotId: 's1',
        workItemId: 'W',
        role: 'possible',
        status: 'proposed',
        codeStatement: 'unknown',
      },
    ];
    db.evidence = [DEPLOYED_BEFORE];
  });

  it('an earlier deployment does not heal it once the owner approves the follow-up', async () => {
    await receivePullRequestFiles(merged, { repository: 'acme/app' });
    approve();
    await settleSoreSpots(['s1'], { cause: 'review' });
    expect(db.states.get('s1')).toBe('open');
  });
  it('without the merge, the same deployment heals it', async () => {
    approve();
    await settleSoreSpots(['s1'], { cause: 'review' });
    expect(db.states.get('s1')).toBe('healed');
  });
  it('a merge in another repository does not hold it back', async () => {
    await receivePullRequestFiles(
      { ...merged, repository: 'acme/web' },
      { repository: 'acme/web' },
    );
    approve();
    await settleSoreSpots(['s1'], { cause: 'review' });
    expect(db.states.get('s1')).toBe('healed');
  });
});

describe('a merge from one repository is kept only for the sore spots it may speak of', () => {
  it('a pull request in acme/app holds back s1 (acme/app), not s2 (acme/billing)', async () => {
    db.roles = [
      {
        soreSpotId: 's1',
        workItemId: 'W',
        role: 'follow_up',
        status: 'approved',
        codeStatement: 'unknown',
      },
      {
        soreSpotId: 's2',
        workItemId: 'W',
        role: 'follow_up',
        status: 'approved',
        codeStatement: 'unknown',
      },
    ];
    db.evidence = [
      {
        workItemId: 'W',
        kind: 'E1',
        state: 'successful',
        at: '2026-12-02T00:00:00.000Z',
        readHow: 'r',
      },
    ];
    await receivePullRequestFiles(
      {
        kind: 'fix_files',
        repository: 'acme/app',
        pullRequestId: 6,
        title: 'x',
        keys: ['DEV-7'],
        paths: [],
      },
      { repository: 'acme/app' },
    );
    await settleSoreSpots(['s1', 's2'], { cause: 'lifecycle' });
    expect(db.states.get('s1')).toBe('open');
    expect(db.states.get('s2')).toBe('healed');
  });
});
