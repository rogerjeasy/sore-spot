/**
 * An answer is bound to the code it was given for, not only to the pull request. On an agent's
 * pull request, or one whose maker cannot be told, a new head commit after the answer was
 * confirmed asks again: a person confirms again. On a person's pull request only new sore files
 * ask again, unless the answer came from an agent or needed a person's confirmation: then a
 * new head asks again whatever maker the check took the pull request for. An answer given with
 * no pull request waiting binds to none.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoreSpotWithState } from '../../src/backend/store/rows';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import { ANSWER_NEW_COMMITS } from '../../src/shared/answerWords';
import { cardStoryLines } from '../../src/shared/agentText';

interface Row {
  id: string;
  pullRequest?: string;
  headSha?: string;
  at: string;
  /** An agent's answer, or one needing a confirmation: only the confirmation's head counts. */
  needs?: boolean;
  /** Given by an agent. */
  agent?: boolean;
}

const state = vi.hoisted(() => ({
  rows: [] as Row[],
  confirmations: [] as Array<{ answerId: string; headSha?: string }>,
  found: [] as unknown[],
}));

vi.mock('../../src/backend/store/ledger/touches', () => ({ placesTouched: async () => [] }));
vi.mock('../../src/backend/jira/issues', () => ({ searchIssues: async () => [] }));
vi.mock('../../src/backend/jira/viewerReader', () => ({ incidentAccess: async () => 'unknown' }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => DEFAULT_SETTINGS,
}));
const latest = (rows: Row[]) => [...rows].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 1);
const asAnswer = ({ needs, agent, ...row }: Row) => ({
  ...row,
  soreSpotId: 'a',
  changeKey: 'w1',
  actorKind: agent ? 'agent' : 'person',
  neededConfirmation: needs === true,
});
vi.mock('../../src/backend/store/ledger/answers', () => ({
  currentAnswersOfChange: async () => latest(state.rows).map(asAnswer),
  currentAnswersApplyingTo: async (_key: string, pullRequest: string) =>
    latest(state.rows.filter((row) => row.pullRequest === pullRequest)).map(asAnswer),
  currentUnboundAnswers: async () =>
    latest(state.rows.filter((row) => row.pullRequest === undefined)).map(asAnswer),
  confirmationsOf: async (ids: readonly string[]) =>
    state.confirmations.filter((row) => ids.includes(row.answerId)),
  // As the statement does: an unbound answer takes this pull request, never a head commit.
  bindAtCheck: async (ids: readonly string[], pullRequest: string) => {
    for (const row of state.rows)
      if (ids.includes(row.id) && row.pullRequest === undefined) row.pullRequest = pullRequest;
  },
}));
vi.mock('../../src/backend/store/support/pullRequests', () => ({
  notePullRequest: async () => undefined,
}));
vi.mock('../../src/backend/services/answerViews', () => ({
  toAnswerViews: async (rows: Array<{ id: string }>) =>
    new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          kind: 'not_affected',
          line: 'a typo fix',
          by: { accountId: 'p1', name: 'Pat' },
          actorKind: 'agent',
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
  buildCards: async (requests: Array<Record<string, unknown> & { soreSpot: { id: string } }>) =>
    requests.map((request) => ({
      soreSpotId: request.soreSpot.id,
      currentAnswer: request.answer,
      ...(request.answerOtherPullRequest ? { answerOtherPullRequest: true } : {}),
      ...(request.answerNewCommits ? { answerNewCommits: true } : {}),
      ...(request.answerNoPullRequest ? { answerNoPullRequest: true } : {}),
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

const OLD = 'aaaaaaa1';
const NEW = 'bbbbbbb2';

const fromPullRequest = (
  pullRequest: string,
  headSha: string | undefined,
  by: 'agent' | 'person' | 'unknown',
  preview = false,
) =>
  check({
    actor: { kind: by === 'agent' ? 'agent' : 'person' },
    surface: 'pull_request',
    workItemKey: 'WMR-109',
    repository: 'acme/app',
    paths: ['instance.pp'],
    readers: ['app'],
    publicOnly: true,
    publicRepository: false,
    pullRequest,
    wholeChange: true,
    ...(headSha ? { headSha } : {}),
    ...(by === 'unknown' ? { maybeAgent: true } : {}),
    ...(preview ? { preview: true } : {}),
  });

beforeEach(() => {
  state.rows = [];
  state.confirmations = [];
  state.found = [{ soreSpot, entries: [], isCure: false, planningOnly: false }];
});

describe('an answer and the head commit it was confirmed at', () => {
  it('on an agent’s pull request, a new head after the confirmation asks again, and says why', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#7', headSha: OLD, at: '2026-10-04' }];
    state.confirmations = [{ answerId: 'r1', headSha: OLD }];
    expect((await fromPullRequest('acme/app#7', OLD, 'agent')).outcome).toBe('note');
    const pushed = await fromPullRequest('acme/app#7', NEW, 'agent');
    expect(pushed.outcome).toBe('answer_needed');
    expect(pushed.cards[0]).toMatchObject({ answerNewCommits: true });
    expect(pushed.cards[0]?.currentAnswer).toBeUndefined();
  });

  it('so does one whose maker cannot be told', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#7', headSha: OLD, at: '2026-10-04' }];
    state.confirmations = [{ answerId: 'r1', headSha: OLD }];
    expect((await fromPullRequest('acme/app#7', NEW, 'unknown')).outcome).toBe('answer_needed');
  });

  it('the head it was confirmed at counts, not the one it was given at', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#7', headSha: OLD, at: '2026-10-04' }];
    state.confirmations = [{ answerId: 'r1', headSha: NEW }];
    expect((await fromPullRequest('acme/app#7', NEW, 'agent')).outcome).toBe('note');
  });

  it('an agent’s confirmed answer on a pull request taken for a person’s: a new head asks again', async () => {
    state.rows = [
      { id: 'r1', pullRequest: 'acme/app#7', at: '2026-10-04', agent: true, needs: true },
    ];
    state.confirmations = [{ answerId: 'r1', headSha: OLD }];
    expect((await fromPullRequest('acme/app#7', OLD, 'person')).outcome).toBe('note');
    const pushed = await fromPullRequest('acme/app#7', NEW, 'person');
    expect(pushed.outcome).toBe('answer_needed');
    expect(pushed.cards[0]).toMatchObject({ answerNewCommits: true });
  });

  it('an agent’s answer that needed no confirmation is bound to its head all the same', async () => {
    state.rows = [
      { id: 'r1', pullRequest: 'acme/app#7', headSha: OLD, at: '2026-10-04', agent: true },
    ];
    expect((await fromPullRequest('acme/app#7', NEW, 'person')).outcome).toBe('answer_needed');
  });

  it('a person’s answer that needed a confirmation is bound to the confirmed head', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#7', at: '2026-10-04', needs: true }];
    state.confirmations = [{ answerId: 'r1', headSha: OLD }];
    expect((await fromPullRequest('acme/app#7', NEW, 'person')).outcome).toBe('answer_needed');
  });

  it('a person’s pull request is asked again only for new sore files, not new commits', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#7', headSha: OLD, at: '2026-10-04' }];
    expect((await fromPullRequest('acme/app#7', NEW, 'person')).outcome).toBe('note');
  });

  it('on an agent’s pull request, an answer confirmed at no known head asks again', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#7', at: '2026-10-04' }];
    state.confirmations = [{ answerId: 'r1' }];
    const result = await fromPullRequest('acme/app#7', OLD, 'agent');
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]).toMatchObject({ answerNewCommits: true });
    expect(state.rows[0]?.headSha).toBeUndefined();
  });

  it('on an agent’s pull request, a check that names no head asks again: it fails closed', async () => {
    state.rows = [{ id: 'r1', pullRequest: 'acme/app#7', headSha: OLD, at: '2026-10-04' }];
    state.confirmations = [{ answerId: 'r1', headSha: OLD }];
    const result = await fromPullRequest('acme/app#7', undefined, 'agent');
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]).toMatchObject({ answerNewCommits: true });
    expect((await fromPullRequest('acme/app#7', undefined, 'unknown')).outcome).toBe(
      'answer_needed',
    );
    // A person's pull request is not bound to a head, so a missing one changes nothing.
    expect((await fromPullRequest('acme/app#7', undefined, 'person')).outcome).toBe('note');
  });

  it('a head the check filled in is never taken as the head a person confirmed', async () => {
    state.rows = [
      { id: 'r1', pullRequest: 'acme/app#7', headSha: OLD, at: '2026-10-04', needs: true },
    ];
    state.confirmations = [{ answerId: 'r1' }];
    expect((await fromPullRequest('acme/app#7', OLD, 'agent')).outcome).toBe('answer_needed');
  });

  it('the card says a person confirms again', () => {
    expect(ANSWER_NEW_COMMITS).toBe(
      'New commits since this answer was confirmed: a person confirms again.',
    );
    const card = {
      soreSpotId: 'a',
      state: 'open',
      form: 'full',
      world: 'real',
      sameCause: false,
      places: [],
      team: 'Payments',
      asked: 'answer',
      answerNewCommits: true,
    } as unknown as Parameters<typeof cardStoryLines>[0];
    expect(cardStoryLines(card)).toContain(ANSWER_NEW_COMMITS);
  });
});

describe('an answer given with no pull request waiting', () => {
  it('binds to no pull request checked after it: each asks for its own', async () => {
    state.rows = [{ id: 'r1', at: '2026-10-04' }];
    const result = await fromPullRequest('acme/app#9', OLD, 'person');
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]).toMatchObject({ answerNoPullRequest: true });
    expect(state.rows[0]?.pullRequest).toBeUndefined();
  });

  it('a preview binds nothing', async () => {
    state.rows = [{ id: 'r1', at: '2026-10-04' }];
    await fromPullRequest('acme/app#9', OLD, 'person', true);
    expect(state.rows[0]?.pullRequest).toBeUndefined();
  });
});
