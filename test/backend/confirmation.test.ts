/**
 * A second person confirms an agent's answer. On a site's own records the person the agent
 * works for cannot confirm it; on sample data they may, so one person can try the loop alone.
 * Enforced where the confirmation is recorded, not only on the screen.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerRow } from '../../src/backend/store/rows';

const state = vi.hoisted(() => ({
  answer: undefined as Partial<AnswerRow> | undefined,
  canEdit: true,
  recorded: [] as unknown[],
}));

vi.mock('../../src/backend/store/ledger/answers', () => ({
  confirmationsOf: async () => [],
  findAnswer: async () => state.answer,
  recordConfirmation: async (row: unknown) => {
    state.recorded.push(row);
    return true;
  },
  currentAnswersOfChange: async () => [],
  recordAnswer: async () => ({}),
}));
vi.mock('../../src/backend/store/support/pullRequests', () => ({
  pullRequestsWaiting: async () => [],
  waitingNotes: async () => [],
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => state.canEdit }));

const { confirmAnswer } = await import('../../src/backend/services/confirmations');

const AGENT_ANSWER: Partial<AnswerRow> = {
  id: 'a1',
  workItemId: '10',
  actorKind: 'agent',
  byAccountId: 'ines',
  byName: 'Inès Duarte',
  neededConfirmation: true,
};

describe('confirming an agent’s answer', () => {
  beforeEach(() => {
    state.recorded = [];
    state.canEdit = true;
  });

  it('refuses the person the agent works for, on a site’s own records, and names them', async () => {
    state.answer = { ...AGENT_ANSWER, world: 'real' };
    await expect(confirmAnswer('a1', { accountId: 'ines', name: 'Inès Duarte' })).rejects.toThrow(
      'Someone other than Inès Duarte must confirm this: the agent works for them.',
    );
    expect(state.recorded).toEqual([]);
  });

  it('records a confirmation by someone else on a site’s own records', async () => {
    state.answer = { ...AGENT_ANSWER, world: 'real' };
    await confirmAnswer('a1', { accountId: 'tom', name: 'Tom Okafor' });
    expect(state.recorded).toEqual([{ answerId: 'a1', byAccountId: 'tom', byName: 'Tom Okafor' }]);
  });

  it('lets the same person confirm on sample data, so one person can try it alone', async () => {
    state.answer = { ...AGENT_ANSWER, world: 'sample' };
    await confirmAnswer('a1', { accountId: 'ines', name: 'Inès Duarte' });
    expect(state.recorded).toHaveLength(1);
  });

  it('still needs the right to edit the work item', async () => {
    state.answer = { ...AGENT_ANSWER, world: 'real' };
    state.canEdit = false;
    await expect(confirmAnswer('a1', { accountId: 'tom' })).rejects.toThrow(
      'Confirming an answer needs the right to edit its work item.',
    );
  });
});
