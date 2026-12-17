/**
 * Where an agent's answer needs another person, the person it works for cannot step around
 * that by answering the same thing themselves: on a work item where their agent answered,
 * their own answer waits for someone else's confirmation too. On sample data it stands, so one
 * person can try the loop alone.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerRow } from '../../src/backend/store/rows';

const state = vi.hoisted(() => ({
  line: 'confirm' as string,
  world: 'real' as string,
  agentAnswered: [] as Array<{
    changeKey: string;
    soreSpotId?: string;
    accountId: string;
    at?: string;
  }>,
  touched: [] as string[],
  /** What a pull request's files match now, for this sore spot. */
  matched: [] as string[],
  recorded: [] as Array<Partial<AnswerRow>>,
  confirmed: [] as unknown[],
  answer: undefined as Partial<AnswerRow> | undefined,
  roles: [] as Array<{ soreSpotId: string; role: string; status: string }>,
}));

vi.mock('../../src/backend/services/checkMatch', () => ({
  findTouched: async () => ({
    found: [{ soreSpot: { id: 's1' }, entries: state.matched.map((id) => ({ id })) }],
  }),
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => state.roles,
}));

vi.mock('../../src/core/severity', () => ({ severityLevel: () => 'p1' }));
vi.mock('../../src/core/threshold', () => ({
  isAnswerAsked: () => true,
  agentLineAt: () => state.line,
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ priorityOrder: [] }),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpot: async (id: string) => ({
    id,
    state: 'open',
    world: state.world,
    team: 'Payments',
    incidentKey: 'INC-1',
  }),
}));
vi.mock('../../src/backend/services/workItems', () => ({
  UserError: class UserError extends Error {},
  nameWorkItem: async (key: string) => ({ item: { id: '10', itemKey: key, title: 'Tidy' } }),
}));
vi.mock('../../src/backend/services/changes', () => ({
  changeKeyOf: (id: string) => `jira:${id}`,
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  confirmationsOf: async () => [],
  currentAnswersOfChange: async () => [],
  agentAnsweredFor: async (asked: {
    changeKey: string;
    soreSpotId: string;
    accountId: string;
    since: string;
  }) =>
    state.agentAnswered.some(
      (each) =>
        each.accountId === asked.accountId &&
        (each.changeKey === asked.changeKey ||
          (each.soreSpotId === asked.soreSpotId && (each.at ?? '') >= asked.since)),
    ),
  recordAnswer: async (row: Partial<AnswerRow>) => {
    state.recorded.push(row);
    return { ...row, id: `a${state.recorded.length}` };
  },
  findAnswer: async () => state.answer,
  recordConfirmation: async (row: unknown) => {
    state.confirmed.push(row);
    return true;
  },
}));
vi.mock('../../src/backend/store/ledger/touches', () => ({
  recordTouch: async () => true,
  placesTouched: async () => state.touched,
}));
vi.mock('../../src/backend/store/ledger/waiting', () => ({
  recordWaitingEntry: async () => true,
  listWaitingOf: async () => [],
}));
vi.mock('../../src/backend/writer/effects', () => ({ requestChange: async () => undefined }));
vi.mock('../../src/backend/jobs/queue', () => ({ enqueue: async () => undefined }));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => [],
  isUnfinished: () => true,
}));
vi.mock('../../src/backend/requester', () => ({ actorHash: async () => 'h' }));
// No pull request's check waits on the work item: answers stand for any.
vi.mock('../../src/backend/store/support/pullRequests', () => ({
  pullRequestsWaiting: async () => [],
  waitingNotes: async () => [],
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => true }));

const { giveAnswer } = await import('../../src/backend/services/answers');
const { confirmAnswer } = await import('../../src/backend/services/confirmations');

const INES = { accountId: 'ines', name: 'Inès Duarte' };
const answerBy = (kind: 'agent' | 'person') =>
  giveAnswer({
    soreSpotId: 's1',
    workItemKey: 'PAY-9',
    kind: 'not_affected',
    line: 'Only the docs changed.',
    actor: { kind, accountId: 'ines' },
    by: INES,
    surface: kind === 'agent' ? 'tool' : 'panel',
    readers: ['user'],
    covers: kind === 'agent' ? undefined : [],
  } as never);

beforeEach(() => {
  state.line = 'confirm';
  state.world = 'real';
  state.agentAnswered = [];
  state.recorded = [];
  state.confirmed = [];
  state.roles = [];
  state.touched = [];
  state.matched = [];
});

describe('a person’s own answer where their agent answered', () => {
  it('needs someone else’s confirmation, as the agent’s did', async () => {
    state.agentAnswered = [{ changeKey: 'jira:10', accountId: 'ines' }];
    const given = await answerBy('person');
    expect(given.neededConfirmation).toBe(true);
  });
  it('and they cannot confirm it themselves', async () => {
    state.answer = {
      id: 'a1',
      workItemId: '10',
      actorKind: 'person',
      byAccountId: 'ines',
      byName: 'Inès Duarte',
      neededConfirmation: true,
      world: 'real',
    };
    await expect(confirmAnswer('a1', INES)).rejects.toThrow(
      'Someone other than Inès Duarte must confirm this: their agent also answered on this work item, or on this sore spot in the last 30 days.',
    );
    await confirmAnswer('a1', { accountId: 'tom', name: 'Tom Okafor' });
    expect(state.confirmed).toHaveLength(1);
  });
  it('stands at once where no agent of theirs answered on the work item', async () => {
    state.agentAnswered = [{ changeKey: 'jira:10', accountId: 'someone-else' }];
    expect((await answerBy('person')).neededConfirmation).toBe(false);
  });
  it('stands at once where an agent’s answer needs no person', async () => {
    state.line = 'answer';
    state.agentAnswered = [{ changeKey: 'jira:10', accountId: 'ines' }];
    expect((await answerBy('person')).neededConfirmation).toBe(false);
  });
  it('stands at once on sample data', async () => {
    state.world = 'sample';
    state.agentAnswered = [{ changeKey: 'jira:10', accountId: 'ines' }];
    expect((await answerBy('person')).neededConfirmation).toBe(false);
  });
  it('the agent’s own answer still needs confirmation', async () => {
    expect((await answerBy('agent')).neededConfirmation).toBe(true);
  });
});

describe('the follow-up’s fix: the quick answer of a sore spot’s own follow-up', () => {
  const quick = (line = '') =>
    giveAnswer({
      soreSpotId: 's1',
      workItemKey: 'WMR-6',
      kind: 'follow_up_fix',
      line,
      actor: { kind: 'person', accountId: 'ines' },
      by: INES,
      surface: 'panel',
      readers: ['user'],
      covers: [],
    } as never);
  it('is recorded on its own approved follow-up, with a line of its own when none is typed', async () => {
    state.roles = [{ soreSpotId: 's1', role: 'follow_up', status: 'approved' }];
    const given = await quick();
    expect(given).toMatchObject({ kind: 'follow_up_fix', line: 'This is the follow-up’s fix.' });
  });
  it('is refused on any other work item, or a follow-up nobody approved', async () => {
    await expect(quick('it is')).rejects.toThrow(/not an approved follow-up of this sore spot/);
    state.roles = [{ soreSpotId: 's1', role: 'follow_up', status: 'proposed' }];
    await expect(quick('it is')).rejects.toThrow(/not an approved follow-up/);
    state.roles = [{ soreSpotId: 'other', role: 'follow_up', status: 'approved' }];
    await expect(quick('it is')).rejects.toThrow(/not an approved follow-up/);
    expect(state.recorded).toHaveLength(0);
  });
  it('at "confirm", an agent’s quick answer needs a person, like any other', async () => {
    state.roles = [{ soreSpotId: 's1', role: 'follow_up', status: 'approved' }];
    const given = await giveAnswer({
      soreSpotId: 's1',
      workItemKey: 'WMR-6',
      kind: 'follow_up_fix',
      line: '',
      actor: { kind: 'agent', accountId: 'ines' },
      by: INES,
      surface: 'tool',
      readers: ['user'],
    } as never);
    expect(given.neededConfirmation).toBe(true);
  });
});

describe('the rule holds across work items: per person and sore spot, for 30 days', () => {
  const recently = new Date(Date.now() - 5 * 86_400_000).toISOString();
  const long = new Date(Date.now() - 40 * 86_400_000).toISOString();
  it('their agent answered this sore spot on another work item: theirs needs someone else', async () => {
    state.agentAnswered = [
      { changeKey: 'jira:77', soreSpotId: 's1', accountId: 'ines', at: recently },
    ];
    expect((await answerBy('person')).neededConfirmation).toBe(true);
  });
  it('not for another sore spot, nor more than 30 days ago', async () => {
    state.agentAnswered = [
      { changeKey: 'jira:77', soreSpotId: 's2', accountId: 'ines', at: recently },
      { changeKey: 'jira:78', soreSpotId: 's1', accountId: 'ines', at: long },
    ];
    expect((await answerBy('person')).neededConfirmation).toBe(false);
  });
});

describe('an answer keeps only what the card it answers showed', () => {
  const onCard = (covers: string[] | undefined, more: Record<string, unknown> = {}) =>
    giveAnswer({
      soreSpotId: 's1',
      workItemKey: 'PAY-9',
      kind: 'not_affected',
      line: 'Only the docs changed.',
      actor: { kind: 'person', accountId: 'ines' },
      by: INES,
      surface: 'panel',
      readers: ['user'],
      covers,
      ...more,
    } as never);
  it('stores the card’s own matched entries, not every one a check of the work item recorded', async () => {
    // An agent's check claimed e3 through the tool; the person's card showed e1 and e2.
    state.touched = ['e1', 'e2', 'e3'];
    expect((await onCard(['e2', 'e1'])).places).toEqual(['e1', 'e2']);
  });
  it('refuses a card naming an entry no check of this change matched', async () => {
    state.touched = ['e1'];
    await expect(onCard(['e1', 'e9'])).rejects.toThrow(/Look at the card again/);
    expect(state.recorded).toHaveLength(0);
  });
  it('a screen must say what its card showed', async () => {
    await expect(onCard(undefined)).rejects.toThrow(/Look at the card again/);
  });
  it('on a pull request: refused when its files now reach an entry the card did not show', async () => {
    state.touched = ['e1', 'e2'];
    state.matched = ['e1', 'e2'];
    const pr = { surface: 'pull_request', changePlaces: { paths: ['a.pp', 'b.pp'] } };
    await expect(onCard(['e1'], pr)).rejects.toThrow(/Look at the card again/);
    expect((await onCard(['e1', 'e2'], pr)).places).toEqual(['e1', 'e2']);
  });
  it('an agent through the tool, with no card, answers for what its checks recorded', async () => {
    state.touched = ['e2', 'e1'];
    expect((await answerBy('agent')).places).toEqual(['e1', 'e2']);
  });
});
