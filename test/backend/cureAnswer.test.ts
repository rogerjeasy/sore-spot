/**
 * A follow-up's own change is the cure of its sore spot, and at a level that asks it answers
 * too: one quick answer, "the follow-up's fix", recorded like any other. At "confirm" a person
 * confirms it; only at a level that asks nothing does it pass unanswered.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoreSpotWithState } from '../../src/backend/store/rows';
import { toBridgeReply } from '../../src/shared/bridge/reply';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import type { AnswerView } from '../../src/shared/views/card';

const state = vi.hoisted(() => ({
  answer: undefined as unknown,
  found: [] as unknown[],
  settings: {} as Record<string, unknown>,
}));

vi.mock('../../src/backend/store/ledger/touches', () => ({ placesTouched: async () => [] }));
vi.mock('../../src/backend/jira/issues', () => ({ searchIssues: async () => [] }));
vi.mock('../../src/backend/jira/viewerReader', () => ({ incidentAccess: async () => 'unknown' }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ ...DEFAULT_SETTINGS, ...state.settings }),
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  confirmationsOf: async () => [],
  currentAnswersOfChange: async () =>
    state.answer ? [{ id: 'ans1', soreSpotId: 'a', changeKey: 'w1', places: [] }] : [],
}));
vi.mock('../../src/backend/services/answerViews', () => ({
  toAnswerViews: async () => new Map(state.answer ? [['ans1', state.answer]] : []),
}));
vi.mock('../../src/backend/services/changes', () => ({ changeKeyOf: (id: string) => id }));
vi.mock('../../src/backend/services/checkMatch', () => ({
  findTouched: async () => ({ found: state.found, healed: [], matchedByPathOnly: false }),
}));
vi.mock('../../src/backend/services/refs', () => ({
  toWorkItemRef: () => ({ key: 'WMR-6', title: 'Tidy varnish' }),
}));
vi.mock('../../src/backend/services/healedNotes', () => ({ readHealedNotes: async () => [] }));
vi.mock('../../src/backend/sample/status', () => ({ loadedSampleWorld: async () => 'wikimedia' }));
vi.mock('../../src/backend/services/touches', () => ({ recordTouches: async () => undefined }));
vi.mock('../../src/backend/services/workItems', () => ({
  nameWorkItem: async () => ({ item: { id: 'w1', itemKey: 'WMR-6', title: 't' }, services: [] }),
}));
vi.mock('../../src/backend/services/cards', () => ({
  buildCards: async (
    requests: {
      soreSpot: { id: string };
      form: string;
      asked: string;
      cure?: boolean;
      answer?: unknown;
    }[],
  ) =>
    requests.map((request) => ({
      soreSpotId: request.soreSpot.id,
      form: request.form,
      asked: request.asked,
      cure: request.cure,
      currentAnswer: request.answer,
      places: [],
      lines: [],
    })),
}));

const { check } = await import('../../src/backend/services/check');

const soreSpot: SoreSpotWithState = {
  id: 'a',
  incidentId: '1',
  incidentKey: 'WMR-4',
  incidentTitle: 'Server errors in every data centre',
  projectKey: 'WMR',
  priorityName: 'Highest',
  isMajor: true,
  hasSecurityLevel: false,
  occurredAt: '2020-01-08T00:00:00.000Z',
  team: 'Traffic',
  audience: 'shared',
  world: 'real',
  origin: 'scan',
  createdAt: '2026-10-02T00:00:00.000Z',
  state: 'open',
  stateAt: '2026-10-03T00:00:00.000Z',
};

const answer = (overrides: Partial<AnswerView>): AnswerView => ({
  id: 'ans1',
  kind: 'follow_up_fix',
  line: 'This is the follow-up’s fix.',
  by: { accountId: 'p1', name: 'Pat' } as AnswerView['by'],
  actorKind: 'person',
  at: '2026-10-04T00:00:00.000Z',
  unconfirmed: false,
  ...overrides,
});

const pullRequest = (actor: 'person' | 'agent' = 'person') =>
  check({
    actor: { kind: actor, accountId: 'p1' },
    surface: 'pull_request',
    workItemKey: 'WMR-6',
    paths: ['modules/varnish/instance.pp'],
    readers: ['app'],
  });

beforeEach(() => {
  state.answer = undefined;
  state.settings = {};
  // "WMR-6 tidy varnish": the follow-up's own pull request, deleting the stopgap.
  state.found = [{ soreSpot, entries: [], isCure: true, planningOnly: false }];
});

describe('the cure at a level that asks', () => {
  it("the reviewer's case: WMR-6 tidy varnish deletes the stopgap and does not pass unanswered", async () => {
    const result = await pullRequest();
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]?.asked).toBe('answer');
    expect(result.curedSoreSpots).toEqual(['a']);
    const reply = toBridgeReply(result);
    expect(reply.passes).toBe(false);
    expect(reply.cards[0]).toMatchObject({ answerable: true, cure: true });
  });
  it('the quick answer lets it through as the cure', async () => {
    state.answer = answer({});
    const result = await pullRequest();
    expect(result.outcome).toBe('cure');
    expect(toBridgeReply(result).passes).toBe(true);
  });
  it('at "confirm", an agent’s quick answer waits for a person, like any other', async () => {
    state.answer = answer({ actorKind: 'agent', unconfirmed: true });
    expect((await pullRequest('agent')).outcome).toBe('answer_needed');
    state.answer = answer({ actorKind: 'agent', unconfirmed: false });
    expect((await pullRequest('agent')).outcome).toBe('cure');
  });
  it('at hands off, an agent may not make even the cure', async () => {
    state.settings = { handsOffLevels: 2 };
    expect((await pullRequest('agent')).outcome).toBe('hands_off');
  });
});

describe('the cure at a level that asks nothing (tell)', () => {
  it('passes unanswered, as the cure', async () => {
    state.settings = { answerLevels: 0, confirmLevels: 0 };
    const result = await pullRequest();
    expect(result.outcome).toBe('cure');
    expect(toBridgeReply(result).cards[0]?.answerable).toBe(false);
  });
});
