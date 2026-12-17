/**
 * Two answers on the same work item and sore spot at once: each read the answer before it,
 * then wrote its own. The waiting list follows whichever answer is current at the end, never
 * a stale read, so the work item is not left waiting behind an answer that no longer waits.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerRow, WaitingEntryRow } from '../../src/backend/store/rows';

const db = vi.hoisted(() => ({
  answers: [] as AnswerRow[],
  waiting: [] as WaitingEntryRow[],
  tick: 0,
  /** When set, the first two reads of the current answer wait for each other. */
  barrier: undefined as undefined | { arrived: number; open: () => void; opened: Promise<void> },
}));

const stamp = () => `2026-12-08T10:00:${String(db.tick++).padStart(2, '0')}.000Z`;

vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({
    priorityOrder: ['Highest'],
    answerLevels: 3,
    confirmLevels: 0,
    handsOffLevels: 0,
  }),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpot: async () => ({
    id: 's1',
    state: 'open',
    world: 'real',
    isMajor: true,
    team: 'Payments',
    incidentKey: 'INC-1',
  }),
}));
vi.mock('../../src/backend/services/workItems', () => ({
  UserError: class UserError extends Error {},
  nameWorkItem: async (key: string) => ({ item: { id: '10', itemKey: key, title: 'Tidy' } }),
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => [
    {
      item: { id: 'F1', itemKey: 'OPS-1', createdAt: '2026-01-01' },
      evaluation: { counts: false },
    },
  ],
  isUnfinished: () => true,
}));
vi.mock('../../src/backend/store/ledger/answers', () => ({
  currentAnswersOfChange: async (changeKey: string) => {
    const barrier = db.barrier;
    if (barrier && barrier.arrived < 2) {
      barrier.arrived += 1;
      if (barrier.arrived === 2) barrier.open();
      await barrier.opened;
    }
    const latest = new Map<string, AnswerRow>();
    const rows = db.answers
      .filter((row) => row.changeKey === changeKey)
      .sort((a, b) => a.at.localeCompare(b.at));
    for (const row of rows) latest.set(row.soreSpotId, row);
    return [...latest.values()];
  },
  agentAnsweredFor: async () => false,
  recordAnswer: async (answer: Omit<AnswerRow, 'id' | 'at'>) => {
    // "Not affected" is written a moment later, so it is the current answer at the end.
    if (db.barrier && answer.kind === 'not_affected')
      await new Promise((resolve) => setTimeout(resolve, 5));
    const row = { ...answer, id: `a${db.answers.length + 1}`, at: stamp() } as AnswerRow;
    db.answers.push(row);
    return row;
  },
}));
vi.mock('../../src/backend/store/ledger/waiting', () => ({
  recordWaitingEntry: async (entry: Omit<WaitingEntryRow, 'id' | 'at'>) => {
    const same = db.waiting.some(
      (row) =>
        row.workItemId === entry.workItemId &&
        row.followUpId === entry.followUpId &&
        row.kind === entry.kind &&
        row.ref === entry.ref,
    );
    if (same) return false;
    db.waiting.push({ ...entry, id: `w${db.waiting.length}`, at: stamp() } as WaitingEntryRow);
    return true;
  },
  listWaitingOf: async (workItemId: string) => {
    const latest = new Map<string, WaitingEntryRow>();
    for (const row of db.waiting.filter((each) => each.workItemId === workItemId))
      latest.set(row.followUpId, row);
    return [...latest.values()].filter((row) => row.kind === 'added');
  },
}));
vi.mock('../../src/backend/store/ledger/touches', () => ({
  recordTouch: async () => true,
  placesTouched: async () => [],
}));
vi.mock('../../src/backend/writer/effects', () => ({ requestChange: async () => undefined }));
vi.mock('../../src/backend/jobs/queue', () => ({ enqueue: async () => undefined }));
vi.mock('../../src/backend/requester', () => ({ actorHash: async () => 'h' }));
// No pull request's check waits on the work item: answers stand for any.
vi.mock('../../src/backend/store/support/pullRequests', () => ({
  pullRequestsWaiting: async () => [],
  waitingNotes: async () => [],
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => true }));

const { giveAnswer } = await import('../../src/backend/services/answers');

const answer = (kind: 'waiting' | 'not_affected') =>
  giveAnswer({
    soreSpotId: 's1',
    workItemKey: 'PAY-9',
    kind,
    line: kind === 'waiting' ? 'After OPS-1.' : 'Only docs.',
    actor: { kind: 'person', accountId: 'ines' },
    by: { accountId: 'ines' },
    surface: 'panel',
    readers: ['user'],
    covers: [],
  });

const stillWaiting = () => {
  const latest = new Map<string, WaitingEntryRow>();
  for (const row of db.waiting) latest.set(row.followUpId, row);
  return [...latest.values()].filter((row) => row.kind === 'added').map((row) => row.followUpId);
};

beforeEach(() => {
  db.answers = [];
  db.waiting = [];
  db.tick = 0;
  db.barrier = undefined;
});

function holdBothReads() {
  let open = () => {};
  const opened = new Promise<void>((resolve) => (open = resolve));
  db.barrier = { arrived: 0, open, opened };
}

describe('two answers at once', () => {
  it.each([
    ['waiting first', ['waiting', 'not_affected']],
    ['not affected first', ['not_affected', 'waiting']],
  ] as const)('%s: the list follows the answer that is current', async (_label, kinds) => {
    holdBothReads();
    await Promise.all(kinds.map((kind) => answer(kind)));
    const current = [...db.answers].sort((a, b) => a.at.localeCompare(b.at)).at(-1);
    expect(stillWaiting()).toEqual(current?.kind === 'waiting' ? ['F1'] : []);
  });
  it('one after the other, as before: waiting, then not affected, leaves the list', async () => {
    await answer('waiting');
    expect(stillWaiting()).toEqual(['F1']);
    await answer('not_affected');
    expect(stillWaiting()).toEqual([]);
  });
});
