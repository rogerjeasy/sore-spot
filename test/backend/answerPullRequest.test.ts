/**
 * An answer is bound to the pull request it was given for: another pull request named after the
 * same work item is asked again, and says why. An answer given with no pull request waiting
 * stands only for checks with none (the panel, an agent's preview): a pull request's check asks
 * for an answer of its own. A failing pull request check is noted, so that an answer given in
 * Jira meanwhile is bound to it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoreSpotWithState } from '../../src/backend/store/rows';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';

const state = vi.hoisted(() => ({
  /** The answer rows: id, pull request. */
  rows: [] as Array<{ id: string; pullRequest?: string; at: string }>,
  found: [] as unknown[],
  noted: [] as Array<[string, string, boolean]>,
  noteFails: false,
  batches: [] as Array<[string, string, number, number]>,
}));

vi.mock('../../src/backend/store/ledger/touches', () => ({ placesTouched: async () => [] }));
vi.mock('../../src/backend/jira/issues', () => ({ searchIssues: async () => [] }));
vi.mock('../../src/backend/jira/viewerReader', () => ({ incidentAccess: async () => 'unknown' }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => DEFAULT_SETTINGS,
}));
const latest = (rows: typeof state.rows) =>
  [...rows].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 1);
vi.mock('../../src/backend/store/ledger/answers', () => ({
  currentAnswersOfChange: async () =>
    latest(state.rows).map((row) => ({ ...row, soreSpotId: 'a', changeKey: 'w1' })),
  confirmationsOf: async () => [],
  bindAtCheck: async (ids: readonly string[], pullRequest: string) => {
    for (const row of state.rows)
      if (ids.includes(row.id) && row.pullRequest === undefined) row.pullRequest = pullRequest;
  },
}));
vi.mock('../../src/backend/store/support/pullRequests', () => ({
  notePullRequest: async (workItemId: string, pullRequest: string, waiting: boolean) => {
    if (state.noteFails) throw new Error('storage is down');
    state.noted.push([workItemId, pullRequest, waiting]);
  },
  notePassingBatch: async (
    _workItemId: string,
    pullRequest: string,
    headSha: string,
    batch: { index: number; count: number },
  ) => void state.batches.push([pullRequest, headSha, batch.index, batch.count]),
}));
vi.mock('../../src/backend/services/answerViews', () => ({
  toAnswerViews: async (rows: Array<{ id: string }>) =>
    new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          kind: 'not_affected',
          line: 'only tests change',
          by: { accountId: 'p1', name: 'Pat' },
          actorKind: 'person',
          at: '2026-10-04T00:00:00.000Z',
          unconfirmed: false,
        },
      ]),
    ),
}));
vi.mock('../../src/backend/services/changes', () => ({ changeKeyOf: (id: string) => id }));
vi.mock('../../src/backend/services/checkMatch', () => ({
  findTouched: async () => ({ found: state.found, healed: [], matchedByPathOnly: false }),
}));
vi.mock('../../src/backend/services/refs', () => ({
  toWorkItemRef: () => ({ key: 'WMR-109', title: 't' }),
}));
vi.mock('../../src/backend/services/healedNotes', () => ({ readHealedNotes: async () => [] }));
vi.mock('../../src/backend/sample/status', () => ({ loadedSampleWorld: async () => 'wikimedia' }));
vi.mock('../../src/backend/services/touches', () => ({ recordTouches: async () => undefined }));
vi.mock('../../src/backend/services/workItems', () => ({
  UserError: class UserError extends Error {},
  nameWorkItem: async () => ({ item: { id: 'w1', itemKey: 'WMR-109', title: 't' }, services: [] }),
}));
vi.mock('../../src/backend/services/cards', () => ({
  buildCards: async (requests: { soreSpot: { id: string }; form: string; answer?: unknown }[]) =>
    requests.map((request) => ({
      soreSpotId: request.soreSpot.id,
      form: request.form,
      currentAnswer: request.answer,
      ...((request as { answerOtherPullRequest?: boolean }).answerOtherPullRequest
        ? { answerOtherPullRequest: true }
        : {}),
      ...((request as { answerNoPullRequest?: boolean }).answerNoPullRequest
        ? { answerNoPullRequest: true }
        : {}),
    })),
}));

const { check } = await import('../../src/backend/services/check');

const soreSpot: SoreSpotWithState = {
  id: 'a',
  incidentId: '1',
  incidentKey: 'INC-1',
  incidentTitle: 'Bills sent twice',
  projectKey: 'INC',
  priorityName: 'Highest',
  isMajor: true,
  hasSecurityLevel: false,
  occurredAt: '2026-10-01T00:00:00.000Z',
  team: 'Payments',
  audience: 'shared',
  world: 'real',
  origin: 'scan',
  createdAt: '2026-10-02T00:00:00.000Z',
  state: 'open',
  stateAt: '2026-10-03T00:00:00.000Z',
};

const fromPullRequest = (pullRequest?: string, whole = true) =>
  check({
    actor: { kind: 'person' },
    surface: 'pull_request',
    workItemKey: 'WMR-109',
    repository: 'acme/app',
    paths: ['a.py'],
    readers: ['app'],
    publicOnly: true,
    publicRepository: false,
    ...(pullRequest ? { pullRequest, wholeChange: whole } : {}),
  });

beforeEach(() => {
  state.rows = [];
  state.noted = [];
  state.noteFails = false;
  state.batches = [];
  state.found = [{ soreSpot, entries: [], isCure: false, planningOnly: false }];
});

describe('an answer and the pull request it was given for', () => {
  it('stands for the pull request it was given for', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#12', at: '2026-10-04T00:00:00.000Z' }];
    expect((await fromPullRequest('acme/app#12')).outcome).toBe('note');
  });
  it('another pull request named after the same work item is asked again, and told why', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#12', at: '2026-10-04T00:00:00.000Z' }];
    const result = await fromPullRequest('acme/app#13');
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]).toMatchObject({ answerOtherPullRequest: true });
    expect(result.cards[0]?.currentAnswer).toBeUndefined();
  });
  it('the newest answer of the work item wins: an older pull request’s own is asked again', async () => {
    state.rows = [
      { id: 'r1', pullRequest: 'acme/app#12', at: '2026-10-04T00:00:00.000Z' },
      { id: 'r2', pullRequest: 'acme/app#13', at: '2026-10-05T00:00:00.000Z' },
    ];
    const older = await fromPullRequest('acme/app#12');
    expect(older.outcome).toBe('answer_needed');
    expect(older.cards[0]).toMatchObject({ answerOtherPullRequest: true });
    expect((await fromPullRequest('acme/app#13')).outcome).toBe('note');
  });

  it('a newer answer given unbound, then confirmed for another pull request, still takes back the first', async () => {
    state.rows = [
      { id: 'r1', pullRequest: 'acme/app#12', at: '2026-10-04T00:00:00.000Z' },
      { id: 'r2', at: '2026-10-05T00:00:00.000Z' },
    ];
    expect((await fromPullRequest('acme/app#12')).outcome).toBe('answer_needed');
    // r2 is confirmed while #13 waits, and bound to it.
    state.rows[1]!.pullRequest = 'acme/app#13';
    expect((await fromPullRequest('acme/app#12')).outcome).toBe('answer_needed');
    expect((await fromPullRequest('acme/app#13')).outcome).toBe('note');
  });
  it('of three answers, only the newest speaks: the older pull request is asked again', async () => {
    state.rows = [
      { id: 'r1', pullRequest: 'acme/app#12', at: '2026-10-04T00:00:00.000Z' },
      { id: 'r2', at: '2026-10-05T00:00:00.000Z' },
      { id: 'r3', pullRequest: 'acme/app#13', at: '2026-10-06T00:00:00.000Z' },
    ];
    const revoked = await fromPullRequest('acme/app#12');
    expect(revoked.outcome).toBe('answer_needed');
    expect(revoked.cards[0]).toMatchObject({ answerOtherPullRequest: true });
    expect(revoked.cards[0]?.currentAnswer).toBeUndefined();
    // An answer given after it, for its own pull request, stands.
    expect((await fromPullRequest('acme/app#13')).cards[0]?.currentAnswer?.id).toBe('r3');
  });

  it('a bound “not affected” followed by a newer answer in Jira asks the pull request again', async () => {
    state.rows = [
      { id: 'r1', pullRequest: 'acme/app#12', at: '2026-10-04T00:00:00.000Z' },
      { id: 'r2', at: '2026-10-09T00:00:00.000Z' },
    ];
    const again = await fromPullRequest('acme/app#12');
    expect(again.outcome).toBe('answer_needed');
    expect(again.cards[0]).toMatchObject({ answerNoPullRequest: true });
  });

  it('a newer answer for another pull request never clears this one', async () => {
    state.rows = [{ id: 'r3', pullRequest: 'acme/app#13', at: '2026-10-06T00:00:00.000Z' }];
    const result = await fromPullRequest('acme/app#12');
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]).toMatchObject({ answerOtherPullRequest: true });
  });
  it('one passing batch of a pull request sent in several does not clear its note', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#13', at: '2026-10-04T00:00:00.000Z' }];
    await fromPullRequest('acme/app#13', false);
    expect(state.noted).toEqual([]);
  });
  it('a passing batch of a head commit is told to the waiting list, which keeps count', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#13', at: '2026-10-04T00:00:00.000Z' }];
    await check({
      actor: { kind: 'person' },
      surface: 'pull_request',
      workItemKey: 'WMR-109',
      repository: 'acme/app',
      paths: ['a.py'],
      readers: ['app'],
      publicOnly: true,
      pullRequest: 'acme/app#13',
      headSha: 'aaaaaaa1',
      batch: { index: 2, count: 2 },
    });
    expect(state.batches).toEqual([['acme/app#13', 'aaaaaaa1', 2, 2]]);
    expect(state.noted).toEqual([]);
  });
  it('an answer given with no pull request waiting binds to no pull request checked after it', async () => {
    state.rows = [{ id: 'r1', at: '2026-10-04T00:00:00.000Z' }];
    const first = await fromPullRequest('acme/app#13');
    expect(first.outcome).toBe('answer_needed');
    expect(first.cards[0]).toMatchObject({ answerNoPullRequest: true });
    expect(first.cards[0]?.currentAnswer).toBeUndefined();
    expect(state.rows[0]?.pullRequest).toBeUndefined();
    // A pull request whose title names the same work item cannot take it either.
    expect((await fromPullRequest('acme/app#14')).outcome).toBe('answer_needed');
    // It still stands where no pull request is checked: the panel, an agent's preview.
    expect((await fromPullRequest()).outcome).toBe('note');
  });
  it('a check that names no pull request, as an older Action’s, is not asked again', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#12', at: '2026-10-04T00:00:00.000Z' }];
    expect((await fromPullRequest()).outcome).toBe('note');
  });
  it('a pull request check that does not pass is noted for its work item; one that passes is cleared', async () => {
    await fromPullRequest('acme/app#13');
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#13', at: '2026-10-04T00:00:00.000Z' }];
    await fromPullRequest('acme/app#13');
    expect(state.noted).toEqual([
      ['w1', 'acme/app#13', true],
      ['w1', 'acme/app#13', false],
    ]);
  });
  it('a waiting pull request that cannot be noted fails the check, in plain words, not quietly', async () => {
    state.noteFails = true;
    await expect(fromPullRequest('acme/app#13')).rejects.toThrow(
      'Sore Spot could not keep that this pull request waits for an answer. Run the check again.',
    );
  });
});
