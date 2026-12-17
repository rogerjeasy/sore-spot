/**
 * One confirmation per work item: a person confirms every agent answer the panel shows, at
 * once, under the same rules as one answer, and each answer is recorded as confirmed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerRow, ConfirmationRow } from '../../src/backend/store/rows';

const state = vi.hoisted(() => ({
  current: [] as Partial<AnswerRow>[],
  confirmations: [] as Partial<ConfirmationRow>[],
  canEdit: true,
  recorded: [] as unknown[],
  askedFor: '' as string,
  waiting: [] as string[],
  unreadable: false,
  bound: [] as Array<[string[], string]>,
}));
vi.mock('../../src/backend/services/seenTokens', () => ({
  tokenOf: async (pullRequest: string, headSha: string) => `${pullRequest}@${headSha}`,
  choiceTokenOf: async (pullRequest: string) => `choice:${pullRequest}`,
}));
vi.mock('../../src/backend/store/support/pullRequests', () => ({
  pullRequestsWaiting: async () => {
    if (state.unreadable) throw new Error('storage is down');
    return state.waiting;
  },
  waitingNotes: async () => {
    if (state.unreadable) throw new Error('storage is down');
    return state.waiting.map((pullRequest) => ({ pullRequest }));
  },
}));

vi.mock('../../src/backend/store/ledger/answers', () => ({
  currentAnswersOfChange: async (changeKey: string) => {
    state.askedFor = changeKey;
    return state.current;
  },
  confirmationsOf: async (ids: readonly string[]) =>
    state.confirmations.filter((row) => ids.includes(row.answerId ?? '')),
  recordConfirmation: async (row: unknown) => {
    state.recorded.push(row);
    return true;
  },
  findAnswer: async () => undefined,
  recordAnswer: async () => ({}),
  bindToPullRequest: async (ids: string[], pullRequest: string) =>
    void state.bound.push([ids, pullRequest]),
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => state.canEdit }));

const { confirmAnswersOnWorkItem } = await import('../../src/backend/services/confirmations');

const agentAnswer = (id: string, change: Partial<AnswerRow> = {}): Partial<AnswerRow> => ({
  id,
  workItemId: '10',
  soreSpotId: `s-${id}`,
  actorKind: 'agent',
  byAccountId: 'ines',
  byName: 'Inès Duarte',
  neededConfirmation: true,
  world: 'real',
  ...change,
});

const TOM = { accountId: 'tom', name: 'Tom Okafor' };
const INES = { accountId: 'ines', name: 'Inès Duarte' };

describe('confirming every answer on a work item at once', () => {
  beforeEach(() => {
    state.current = [agentAnswer('a1'), agentAnswer('a2')];
    state.confirmations = [];
    state.canEdit = true;
    state.recorded = [];
    state.waiting = [];
    state.unreadable = false;
    state.bound = [];
  });

  it('binds the answers it confirms to the pull request whose check waits', async () => {
    state.waiting = ['acme/app#12'];
    await confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM);
    expect(state.bound).toEqual([[['a1', 'a2'], 'acme/app#12']]);
  });

  it('with several waiting, binds to the one chosen, and refuses without one', async () => {
    state.waiting = ['acme/app#12', 'acme/app#13'];
    await expect(confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM)).rejects.toThrow(
      'Several pull requests wait on this work item. Choose the one this is for.',
    );
    expect(state.recorded).toEqual([]);
    await confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM, { forPullRequest: 'acme/app#13' });
    expect(state.bound).toEqual([[['a1', 'a2'], 'acme/app#13']]);
  });

  it('never re-binds an answer already given for another pull request: a different choice is refused', async () => {
    state.current = [agentAnswer('a1', { pullRequest: 'acme/app#12' }), agentAnswer('a2')];
    state.waiting = ['acme/app#12', 'acme/app#13'];
    await expect(
      confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM, { forPullRequest: 'acme/app#13' }),
    ).rejects.toThrow('An answer here was given for another pull request than the one you chose.');
    expect(state.recorded).toEqual([]);
    expect(state.bound).toEqual([]);
  });

  it('confirms an answer already bound for its own pull request, with no choice to make', async () => {
    state.current = [
      agentAnswer('a1', { pullRequest: 'acme/app#12' }),
      agentAnswer('a2', { pullRequest: 'acme/app#13' }),
    ];
    state.waiting = ['acme/app#12', 'acme/app#13'];
    const done = await confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM);
    expect(done.confirmed).toBe(2);
    expect(state.bound).toEqual([]);
  });

  it('binds only the answers not yet bound, to the one chosen', async () => {
    state.current = [agentAnswer('a1', { pullRequest: 'acme/app#12' }), agentAnswer('a2')];
    state.waiting = ['acme/app#12', 'acme/app#13'];
    await confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM, { forPullRequest: 'acme/app#12' });
    expect(state.bound).toEqual([[['a2'], 'acme/app#12']]);
  });

  it('refuses a pull request that does not wait, and records nothing', async () => {
    state.waiting = ['acme/app#12'];
    await expect(
      confirmAnswersOnWorkItem('10', ['a1'], TOM, { forPullRequest: 'acme/app#99' }),
    ).rejects.toThrow('The pull request you chose no longer waits for an answer.');
    expect(state.recorded).toEqual([]);
  });

  it('refuses when which pull request waits cannot be read, and records nothing', async () => {
    state.unreadable = true;
    await expect(confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM)).rejects.toThrow(
      'Could not read which pull request waits; try again.',
    );
    expect(state.recorded).toEqual([]);
  });

  it('records one confirmation per answer, by the one person, for a comment-only change on two sore spots', async () => {
    const done = await confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM);
    expect(done).toEqual({ confirmed: 2, leftForSomeoneElse: 0 });
    expect(state.askedFor).toBe('wi:10');
    expect(state.recorded).toEqual([
      { answerId: 'a1', byAccountId: 'tom', byName: 'Tom Okafor' },
      { answerId: 'a2', byAccountId: 'tom', byName: 'Tom Okafor' },
    ]);
  });

  it('refuses the person the agent works for on a site’s own records, and records nothing', async () => {
    await expect(confirmAnswersOnWorkItem('10', ['a1', 'a2'], INES)).rejects.toThrow(
      'Someone other than Inès Duarte must confirm this: the agent works for them.',
    );
    expect(state.recorded).toEqual([]);
  });

  it('leaves their own agent’s answer for someone else, and confirms the rest', async () => {
    state.current = [agentAnswer('a1'), agentAnswer('a2', { byAccountId: 'sam', byName: 'Sam' })];
    const done = await confirmAnswersOnWorkItem('10', ['a1', 'a2'], INES);
    expect(done).toEqual({ confirmed: 1, leftForSomeoneElse: 1 });
    expect(state.recorded).toEqual([
      { answerId: 'a2', byAccountId: 'ines', byName: 'Inès Duarte' },
    ]);
  });

  it('a person’s own answer behind their agent: someone else confirms it, never they', async () => {
    state.current = [agentAnswer('a1', { actorKind: 'person' })];
    await expect(confirmAnswersOnWorkItem('10', ['a1'], INES)).rejects.toThrow(
      'Someone other than Inès Duarte must confirm this: their agent also answered on this work item, or on this sore spot in the last 30 days.',
    );
    expect(state.recorded).toEqual([]);
    expect(await confirmAnswersOnWorkItem('10', ['a1'], TOM)).toEqual({
      confirmed: 1,
      leftForSomeoneElse: 0,
    });
  });

  it('lets the same person confirm them all on sample data, so one person can try it alone', async () => {
    state.current = [
      agentAnswer('a1', { world: 'sample' }),
      agentAnswer('a2', { world: 'sample' }),
    ];
    const done = await confirmAnswersOnWorkItem('10', ['a1', 'a2'], INES);
    expect(done.confirmed).toBe(2);
  });

  it('still needs the right to edit the work item', async () => {
    state.canEdit = false;
    await expect(confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM)).rejects.toThrow(
      'Confirming an answer needs the right to edit its work item.',
    );
    expect(state.recorded).toEqual([]);
  });

  it('skips answers already confirmed and answers that need no confirmation', async () => {
    state.current = [
      agentAnswer('a1'),
      agentAnswer('a2'),
      agentAnswer('a3', { neededConfirmation: false }),
      // A person's own answer, as recorded: needing no confirmation.
      agentAnswer('a4', { actorKind: 'person', neededConfirmation: false }),
    ];
    state.confirmations = [{ answerId: 'a2', byAccountId: 'sam' }];
    const done = await confirmAnswersOnWorkItem('10', ['a1', 'a2', 'a3', 'a4'], TOM);
    expect(done.confirmed).toBe(1);
    expect(state.recorded).toEqual([{ answerId: 'a1', byAccountId: 'tom', byName: 'Tom Okafor' }]);
  });

  it('says when nothing is left to confirm', async () => {
    state.confirmations = [{ answerId: 'a1' }, { answerId: 'a2' }];
    await expect(confirmAnswersOnWorkItem('10', ['a1', 'a2'], TOM)).rejects.toThrow(
      'There is no answer left to confirm on this work item.',
    );
    await expect(confirmAnswersOnWorkItem('10', [], TOM)).rejects.toThrow(
      'There is no answer left to confirm on this work item.',
    );
  });

  it('refuses an answer that is not this work item’s current answer, from another or a stale panel', async () => {
    await expect(confirmAnswersOnWorkItem('10', ['a1', 'elsewhere'], TOM)).rejects.toThrow(
      'The answers on this work item changed since the panel opened.',
    );
    expect(state.recorded).toEqual([]);
  });
});
