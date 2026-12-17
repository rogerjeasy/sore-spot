/**
 * A sore spot whose places span several repositories heals only once each has reported a
 * deployment still standing, none more than 7 days before Done. Done may come after the last
 * report: then coverage is judged again, and a stale report leaves the follow-up unhealed.
 * Jira's own search, which cannot say which repository deployed, heals nothing meanwhile.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  item: undefined as Record<string, unknown> | undefined,
  places: [] as Array<{ soreSpotId: string; repository?: string; status: string }>,
  decisions: [] as Array<Record<string, unknown>>,
  latest: undefined as Record<string, unknown> | undefined,
  evidence: [] as Array<Record<string, unknown>>,
}));

vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItem: async () => state.item,
  findWorkItems: async () => (state.item ? [state.item] : []),
  listRolesOfWorkItems: async () => [
    { role: 'follow_up', soreSpotId: 's1', workItemId: '10015', status: 'approved' },
  ],
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async (ids: string[]) => ids.map((id) => ({ id, world: 'real' })),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async () => state.places,
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
  listDecisions: async () => state.decisions,
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  latestEvidence: async () => (state.latest ? [state.latest] : []),
  recordEvidence: async (row: Record<string, unknown>) => void state.evidence.push(row),
}));

const { recheckCoverageAtDone, awaitingRepositories } =
  await import('../../src/backend/services/pipelineCoverage');

const reported = (repository: string, runId: number, at: string) => ({
  kind: 'pipeline_deployment',
  at,
  detail: { followUpId: '10015', repository, singleRepository: true, pipeline: { runId } },
});

beforeEach(() => {
  state.item = {
    id: '10015',
    itemKey: 'FERN-15',
    world: 'real',
    statusCategory: 'done',
    doneAt: '2026-12-20T00:00:00.000Z',
  };
  state.places = [
    { soreSpotId: 's1', repository: 'acme/app', status: 'approved' },
    { soreSpotId: 's1', repository: 'acme/web', status: 'approved' },
  ];
  state.decisions = [
    reported('acme/app', 1, '2026-12-01T09:00:00.000Z'),
    reported('acme/web', 2, '2026-12-19T09:00:00.000Z'),
  ];
  state.latest = {
    kind: 'E6',
    state: 'successful',
    deploymentSeq: 2,
    readHow: 'Reported by GitHub Actions, acme/web workflow Deploy run 2',
  };
  state.evidence = [];
});

describe('coverage judged again when the follow-up is Done', () => {
  it('a report more than 7 days before Done leaves it partial: unclear, healing nothing', async () => {
    expect(await recheckCoverageAtDone('10015')).toBe(true);
    expect(state.evidence).toEqual([
      expect.objectContaining({ kind: 'E6', state: 'unclear', deploymentSeq: 2 }),
    ]);
    expect(String(state.evidence[0]?.readHow)).not.toContain('acme/app');
  });

  it('every report within 7 days of Done: nothing changes', async () => {
    state.decisions = [
      reported('acme/app', 1, '2026-12-15T09:00:00.000Z'),
      reported('acme/web', 2, '2026-12-19T09:00:00.000Z'),
    ];
    expect(await recheckCoverageAtDone('10015')).toBe(false);
    expect(state.evidence).toEqual([]);
  });

  it('a follow-up not done, or whose latest evidence is not a pipeline’s success, is left alone', async () => {
    state.latest = { kind: 'E1', state: 'successful' };
    expect(await recheckCoverageAtDone('10015')).toBe(false);
    state.latest = { kind: 'E6', state: 'successful', deploymentSeq: 2 };
    state.item = { ...state.item, statusCategory: 'in_progress', doneAt: undefined };
    expect(await recheckCoverageAtDone('10015')).toBe(false);
    expect(state.evidence).toEqual([]);
  });
});

describe('awaitingRepositories: what Jira’s search may not heal', () => {
  it('a follow-up whose sore spot names two repositories, one not reported', async () => {
    state.decisions = [reported('acme/web', 2, '2026-12-19T09:00:00.000Z')];
    expect(await awaitingRepositories(['10015'])).toEqual(new Set(['10015']));
  });

  it('one repository named: Jira’s search may heal it as before', async () => {
    state.places = [{ soreSpotId: 's1', repository: 'acme/app', status: 'approved' }];
    state.decisions = [];
    expect(await awaitingRepositories(['10015'])).toEqual(new Set());
  });
});
