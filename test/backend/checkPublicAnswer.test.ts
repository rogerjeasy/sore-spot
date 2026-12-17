/**
 * A pull request check in a public pairing: its cards are restricted, yet an answer still
 * counts. Only the answer's own words, and what it waits for, stay out of the comment.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SoreSpotWithState } from '../../src/backend/store/rows';
import { DEFAULT_SETTINGS } from '../../src/shared/settings';
import type { AnswerView } from '../../src/shared/views/card';

const state = vi.hoisted(() => ({
  answer: undefined as unknown,
  found: [] as unknown[],
}));

vi.mock('../../src/backend/store/ledger/touches', () => ({ placesTouched: async () => [] }));
vi.mock('../../src/backend/jira/issues', () => ({ searchIssues: async () => [] }));
vi.mock('../../src/backend/jira/viewerReader', () => ({ incidentAccess: async () => 'unknown' }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => DEFAULT_SETTINGS,
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  confirmationsOf: async () => [],
  currentAnswersOfChange: async () =>
    state.answer ? [{ id: 'ans1', soreSpotId: 'a', changeKey: 'w1' }] : [],
}));
vi.mock('../../src/backend/services/answerViews', () => ({
  toAnswerViews: async () => new Map(state.answer ? [['ans1', state.answer]] : []),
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
  nameWorkItem: async () => ({ item: { id: 'w1', itemKey: 'WMR-109', title: 't' }, services: [] }),
}));
vi.mock('../../src/backend/services/cards', () => ({
  buildCards: async (requests: { soreSpot: { id: string }; form: string; answer?: unknown }[]) =>
    requests.map((request) => ({
      soreSpotId: request.soreSpot.id,
      form: request.form,
      currentAnswer: request.answer,
    })),
}));

const { check } = await import('../../src/backend/services/check');

const soreSpot = (audience: 'shared' | 'limited'): SoreSpotWithState => ({
  id: 'a',
  incidentId: '1',
  incidentKey: 'INC-1',
  incidentTitle: 'Bills sent twice',
  projectKey: 'INC',
  priorityName: 'Highest',
  isMajor: true,
  hasSecurityLevel: audience === 'limited',
  occurredAt: '2026-10-01T00:00:00.000Z',
  team: 'Payments',
  audience,
  world: 'real',
  origin: 'scan',
  createdAt: '2026-10-02T00:00:00.000Z',
  state: 'open',
  stateAt: '2026-10-03T00:00:00.000Z',
});

const answer = (overrides: Partial<AnswerView>): AnswerView => ({
  id: 'ans1',
  kind: 'not_affected',
  line: 'only tests change',
  by: { accountId: 'p1', name: 'Pat' } as AnswerView['by'],
  actorKind: 'person',
  at: '2026-10-04T00:00:00.000Z',
  unconfirmed: false,
  ...overrides,
});

const pullRequest = (publicRepository: boolean) =>
  check({
    actor: { kind: 'person' },
    surface: 'pull_request',
    workItemKey: 'WMR-109',
    paths: ['a.py'],
    readers: ['app'],
    publicOnly: true,
    publicRepository,
  });

const touching = (audience: 'shared' | 'limited') => [
  { soreSpot: soreSpot(audience), entries: [], isCure: false, planningOnly: false },
];

beforeEach(() => {
  state.answer = undefined;
  state.found = touching('shared');
});

describe('check: a public pairing still counts the answer', () => {
  for (const publicRepository of [false, true]) {
    it(`lets an answered change go ahead (public repository: ${publicRepository})`, async () => {
      expect((await pullRequest(publicRepository)).outcome).toBe('answer_needed');
      state.answer = answer({});
      expect((await pullRequest(publicRepository)).outcome).toBe('note');
    });
  }

  it('counts the answer of a limited sore spot, whose card is restricted', async () => {
    state.found = touching('limited');
    state.answer = answer({});
    const result = await pullRequest(false);
    expect(result.outcome).toBe('note');
    expect(result.cards[0]?.form).toBe('restricted');
  });

  it('leaves the answer’s words and what it waits for out of a restricted card', async () => {
    const waitingFor = { key: 'OPS-7', title: 'Secret fix' } as AnswerView['waitingFor'];
    state.answer = answer({ kind: 'waiting', line: 'waits for the secret fix', waitingFor });
    const result = await pullRequest(true);
    expect(result.outcome).toBe('waiting');
    expect(result.waitingFor).toBeUndefined();
    expect(result.cards[0]?.currentAnswer).toMatchObject({ kind: 'waiting', line: '' });
    expect(result.cards[0]?.currentAnswer?.waitingFor).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('keeps the shared card’s words in a private repository', async () => {
    state.answer = answer({});
    const result = await pullRequest(false);
    expect(result.cards[0]?.form).toBe('full');
    expect(result.cards[0]?.currentAnswer?.line).toBe('only tests change');
  });

  it('still waits for a person to confirm an agent’s answer', async () => {
    state.answer = answer({ actorKind: 'agent', unconfirmed: true });
    const result = await pullRequest(true);
    expect(result.outcome).toBe('answer_needed');
    expect(result.cards[0]?.currentAnswer?.unconfirmed).toBe(true);
  });
});
