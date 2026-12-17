/**
 * The lifecycle service with its store and Jira replaced: what a settle does to waiting work
 * and to a healed sore spot. Each test sets up the records the rule reads.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluateFollowUp } from '../../src/core/lifecycle';
import type { FollowUpFact } from '../../src/core/lifecycle';
import type { FollowUp } from '../../src/backend/services/followUps';
import type { TransitionRow, WaitingEntryRow } from '../../src/backend/store/rows';
vi.mock('../../src/backend/services/pipelineCoverage', () => ({
  recheckCoverageAtDone: async () => false,
  awaitingRepositories: async () => new Set(),
}));

const state = vi.hoisted(() => ({
  followUps: [] as unknown[],
  approved: true,
  latest: undefined as unknown,
  waitingFor: new Map<string, unknown[]>(),
  releasedBy: new Map<string, unknown[]>(),
  recorded: [] as unknown[],
  changes: [] as Array<{
    effect: { kind: string; issueId?: string; blockedId?: string; lines?: string[] };
    cause: string;
  }>,
  transitions: [] as unknown[],
}));

vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => state.followUps,
}));
vi.mock('../../src/backend/store/catalogue/cards', () => ({
  approvedCards: async () => (state.approved ? [{ soreSpotId: 's1' }] : []),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({ findSoreSpots: async () => [] }));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => [],
}));
vi.mock('../../src/backend/store/db', () => ({ nowIso: () => '2026-12-08T00:00:00.000Z' }));
vi.mock('../../src/backend/store/ledger/transitions', () => ({
  latestTransition: async () => state.latest,
  appendTransition: async (next: { state: string }) => {
    const row = { id: `t${state.transitions.length + 1}`, seq: 1, at: 'now', ...next };
    state.transitions.push(row);
    return row;
  },
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({
    site: { installedAt: '2026-06-01T00:00:00.000Z', hasCodeHost: true, hasDeploymentInfo: true },
  }),
}));
vi.mock('../../src/backend/services/acceptanceTerms', () => ({
  readAcceptance: async () => undefined,
  isAcceptanceActive: () => false,
}));
vi.mock('../../src/backend/store/ledger/waiting', () => ({
  listWaitingFor: async (id: string) => state.waitingFor.get(id) ?? [],
  listReleasedBy: async (id: string) => state.releasedBy.get(id) ?? [],
  recordWaitingEntry: async (entry: unknown) => {
    state.recorded.push(entry);
    return true;
  },
}));
vi.mock('../../src/backend/writer/effects', () => ({
  requestChange: async (effect: never, cause: string) => {
    state.changes.push({ effect, cause });
  },
}));
vi.mock('../../src/backend/jobs/queue', () => ({ enqueue: async () => undefined }));
vi.mock('../../src/backend/services/agentAssignee', () => ({
  agentAssigneeOf: async () => undefined,
}));

const { settle } = await import('../../src/backend/services/lifecycle');

const SITE = {
  hasCodeHost: true,
  hasDeploymentInfo: true,
  installedAt: '2026-06-01T00:00:00.000Z',
};
const DEPLOYED_AT = '2026-11-02T09:00:00.000Z';

function followUp(id: string, change: Partial<FollowUpFact> = {}): FollowUp {
  const fact: FollowUpFact = {
    workItemId: id,
    key: `OPS-${id}`,
    statusCategory: 'in_progress',
    declined: false,
    codeStatement: 'unknown',
    hasCommits: true,
    ...change,
  };
  return {
    soreSpotId: 's1',
    role: {
      id: `r${id}`,
      soreSpotId: 's1',
      workItemId: id,
      role: 'follow_up',
      codeStatement: 'unknown',
      status: 'approved',
      createdAt: '',
    },
    item: {
      id,
      itemKey: `OPS-${id}`,
      title: id,
      projectKey: 'OPS',
      statusName: '',
      statusCategory: fact.statusCategory,
      declined: false,
      createdAt: '',
      world: 'real',
      refreshedAt: '',
    },
    evaluation: evaluateFollowUp(fact, SITE),
  };
}

const shipped = (id: string) =>
  followUp(id, {
    statusCategory: 'done',
    doneAt: '2026-11-01T00:00:00.000Z',
    evidence: { kind: 'E1', state: 'successful', at: DEPLOYED_AT, readHow: 'search' },
  });
const rolledBack = (id: string) =>
  followUp(id, {
    statusCategory: 'done',
    doneAt: '2026-11-01T00:00:00.000Z',
    evidence: {
      kind: 'E1',
      state: 'rolled_back',
      at: '2026-11-03T00:00:00.000Z',
      readHow: 'search',
    },
  });

const waitingEntry = (
  workItemId: string,
  followUpId: string,
  kind: 'added' | 'released' = 'added',
  ref = 'answer',
): WaitingEntryRow => ({
  id: `w-${workItemId}`,
  workItemId,
  workItemKey: `APP-${workItemId}`,
  workItemTitle: 'waiting work',
  followUpId,
  soreSpotId: 's1',
  kind,
  ref,
  world: 'real',
  at: '2026-10-01T00:00:00.000Z',
});

const subject = (current: 'open' | 'healed' | 'proposed') => ({
  soreSpot: { id: 's1', incidentId: 'i1' },
  current,
});

beforeEach(() => {
  state.followUps = [];
  state.approved = true;
  state.latest = undefined;
  state.waitingFor = new Map();
  state.releasedBy = new Map();
  state.recorded = [];
  state.changes = [];
  state.transitions = [];
});

describe('waiting work follows the follow-up it waits for', () => {
  it('is released when that follow-up ships, while another keeps the sore spot open', async () => {
    state.followUps = [shipped('x'), followUp('y')];
    state.waitingFor.set('x', [waitingEntry('100', 'x')]);
    state.waitingFor.set('y', [waitingEntry('200', 'y')]);
    const settled = await settle(subject('open'), { cause: 'lifecycle' });
    expect(settled).toMatchObject({ state: 'open', changed: false });
    expect(state.recorded).toEqual([
      expect.objectContaining({ workItemId: '100', followUpId: 'x', kind: 'released' }),
    ]);
    const comment = state.changes.find((change) => change.effect.kind === 'comment');
    expect(comment?.effect.issueId).toBe('100');
    expect(comment?.effect.lines?.[0]).toContain('OPS-x was deployed');
    expect(
      state.changes.some(
        (change) => change.effect.kind === 'unlink_waiting' && change.effect.blockedId === '100',
      ),
    ).toBe(true);
    // Work waiting for the unfinished follow-up stays.
    expect(
      state.changes.some(
        (change) => change.effect.issueId === '200' || change.effect.blockedId === '200',
      ),
    ).toBe(false);
  });

  it('names the change record a release rests on (E5)', async () => {
    const readHow = 'Deployed to Production by change ITO-181 (Deployment 14 of Billing:master)';
    state.followUps = [
      followUp('x', {
        statusCategory: 'done',
        doneAt: '2026-11-01T00:00:00.000Z',
        evidence: { kind: 'E5', state: 'successful', at: DEPLOYED_AT, readHow },
      }),
    ];
    state.waitingFor.set('x', [waitingEntry('100', 'x')]);
    const settled = await settle(subject('open'), { cause: 'lifecycle' });
    expect(settled).toMatchObject({ state: 'healed', changed: true });
    const comment = state.changes.find((change) => change.effect.kind === 'comment');
    expect(comment?.effect.lines).toEqual([
      'OPS-x is in production. This work can go ahead.',
      `${readHow}.`,
      '— Sore Spot',
    ]);
  });

  it('does not release work for a follow-up deployed only to Test', async () => {
    state.followUps = [
      followUp('x', {
        statusCategory: 'done',
        doneAt: '2026-11-01T00:00:00.000Z',
        evidence: {
          kind: 'E5',
          state: 'elsewhere',
          at: DEPLOYED_AT,
          readHow: 'Deployed to Test by ITO-179; not yet to Production',
        },
      }),
    ];
    state.waitingFor.set('x', [waitingEntry('100', 'x')]);
    const settled = await settle(subject('open'), { cause: 'lifecycle' });
    expect(settled).toMatchObject({ state: 'open', changed: false });
    expect(state.changes).toEqual([]);
  });

  it('is released with the healing when the last follow-up ships', async () => {
    state.followUps = [shipped('x')];
    state.waitingFor.set('x', [waitingEntry('100', 'x')]);
    const settled = await settle(subject('open'), { cause: 'lifecycle' });
    expect(settled).toMatchObject({ state: 'healed', changed: true });
    // Named by the wait it ends, so a later wait for the same follow-up is released in turn.
    expect(state.recorded).toEqual([expect.objectContaining({ kind: 'released', ref: 'w-100' })]);
  });

  it('writes the same release under the same cause, so a re-run changes nothing in Jira', async () => {
    state.followUps = [shipped('x'), followUp('y')];
    state.waitingFor.set('x', [waitingEntry('100', 'x')]);
    await settle(subject('open'), { cause: 'lifecycle' });
    await settle(subject('open'), { cause: 'lifecycle' });
    const causes = state.changes
      .filter((change) => change.effect.kind === 'comment')
      .map((change) => change.cause);
    expect(new Set(causes).size).toBe(1);
  });

  it('is held again when that follow-up is rolled back, even if the sore spot stays open', async () => {
    state.followUps = [rolledBack('x'), followUp('y')];
    state.releasedBy.set('x', [
      waitingEntry('100', 'x', 'released', 'follow-up:x'),
      waitingEntry('300', 'x', 'released', 'ended:done:300'),
    ]);
    const settled = await settle(subject('open'), { cause: 'rollback' });
    expect(settled.state).toBe('open');
    expect(state.recorded).toEqual([expect.objectContaining({ workItemId: '100', kind: 'added' })]);
    expect(state.changes.map((change) => change.effect.kind).sort()).toEqual([
      'comment',
      'link_waiting',
    ]);
  });

  it('a rollback that reopens a healed sore spot holds the released work again', async () => {
    state.latest = {
      id: 't0',
      state: 'healed',
      evidence: { followUps: [{ workItemId: 'x', counts: true }] },
    } as Partial<TransitionRow>;
    state.followUps = [rolledBack('x')];
    state.releasedBy.set('x', [waitingEntry('100', 'x', 'released', 't0')]);
    const settled = await settle(subject('healed'), { cause: 'rollback' });
    expect(settled).toMatchObject({ state: 'open', changed: true });
    expect(state.recorded).toEqual([
      // Named by the go-ahead it takes back.
      expect.objectContaining({ workItemId: '100', kind: 'added', ref: 'w-100' }),
    ]);
  });
});

describe('a healing is not for ever', () => {
  const healedWith = (ids: string[]) => ({
    id: 't0',
    state: 'healed',
    evidence: { followUps: ids.map((workItemId) => ({ workItemId, counts: true })) },
  });

  it('reopens when a new unfinished follow-up is linked', async () => {
    state.latest = healedWith(['x']);
    state.followUps = [shipped('x'), followUp('z')];
    const settled = await settle(subject('healed'), { cause: 'formation' });
    expect(settled).toMatchObject({ state: 'open', changed: true });
    expect(state.transitions).toEqual([
      expect.objectContaining({ state: 'open', cause: 'formation' }),
    ]);
  });

  it('reopens when the follow-up that counted is reopened', async () => {
    state.latest = healedWith(['x']);
    state.followUps = [followUp('x')];
    expect((await settle(subject('healed'), { cause: 'lifecycle' })).state).toBe('open');
  });

  it('stays healed for history done before the install, once a pipeline appears', async () => {
    state.latest = healedWith([]);
    state.followUps = [
      followUp('h', { statusCategory: 'done', doneAt: '2026-01-01T00:00:00.000Z' }),
    ];
    expect(await settle(subject('healed'), { cause: 'lifecycle' })).toMatchObject({
      state: 'healed',
      changed: false,
    });
    expect(state.transitions).toEqual([]);
  });

  it('a scan-healed sore spot nobody approved goes back to proposed', async () => {
    state.approved = false;
    state.latest = healedWith([]);
    state.followUps = [followUp('z')];
    expect((await settle(subject('healed'), { cause: 'scan', fromScan: true })).state).toBe(
      'proposed',
    );
  });
});
