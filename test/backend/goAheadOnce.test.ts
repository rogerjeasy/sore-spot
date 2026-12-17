/**
 * A waiting work item is told to go ahead once for each time it waited: reading the same
 * deployment again, or reading it back from Jira with another date, posts nothing more, and
 * every go-ahead reads the same way.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WaitingEntryRow } from '../../src/backend/store/rows';

const ledger = { rows: [] as WaitingEntryRow[], comments: new Map<string, string[]>() };
let seq = 0;

/** The latest row of each pair, as the ledger's own query reads it. */
const latestOf = (kind: WaitingEntryRow['kind'], followUpId: string) => {
  const latest = new Map<string, WaitingEntryRow>();
  for (const row of ledger.rows.filter((each) => each.followUpId === followUpId))
    latest.set(`${row.workItemId}|${row.followUpId}`, row);
  return [...latest.values()].filter((row) => row.kind === kind);
};

vi.mock('../../src/backend/store/ledger/waiting', () => ({
  recordWaitingEntry: async (entry: Omit<WaitingEntryRow, 'id' | 'at'>) => {
    const duplicate = ledger.rows.some(
      (row) =>
        row.workItemId === entry.workItemId &&
        row.followUpId === entry.followUpId &&
        row.kind === entry.kind &&
        row.ref === entry.ref,
    );
    if (duplicate) return false;
    seq += 1;
    ledger.rows.push({
      ...entry,
      id: `w${seq}`,
      at: `2026-12-17T10:00:${String(seq).padStart(2, '0')}Z`,
    });
    return true;
  },
  listWaitingFor: async (followUpId: string) => latestOf('added', followUpId),
  listReleasedBy: async (followUpId: string) => latestOf('released', followUpId),
}));
vi.mock('../../src/backend/writer/effects', () => ({
  // The writer posts a comment once per dedupe key, as requestEffect does.
  requestChange: async (
    effect: { kind: string; issueId?: string; lines?: string[] },
    cause: string,
  ) => {
    if (effect.kind !== 'comment') return;
    const key = `${effect.issueId}:${cause}`;
    if (!ledger.comments.has(key)) ledger.comments.set(key, effect.lines ?? []);
  },
}));
vi.mock('../../src/backend/services/agentAssignee', () => ({
  agentAssigneeOf: async () => undefined,
}));
vi.mock('../../src/backend/jobs/queue', () => ({ enqueue: async () => undefined }));

const { settleWaiting } = await import('../../src/backend/services/healing');
type FollowUp = Parameters<typeof settleWaiting>[0][number];

const deployed = (kind: string, at: string, readHow = 'Read from Jira'): FollowUp =>
  ({
    soreSpotId: 's1',
    item: { id: 'f6', itemKey: 'WMR-6' },
    evaluation: {
      workItemId: 'f6',
      key: 'WMR-6',
      counts: true,
      verdict: 'deployed',
      hasCode: true,
      evidence: { kind, state: 'successful', at, readHow },
    },
  }) as unknown as FollowUp;

const rolledBack = (at: string): FollowUp => {
  const followUp = deployed('E6', at);
  return {
    ...followUp,
    evaluation: { ...followUp.evaluation, counts: false, verdict: 'rolled_back' },
  } as FollowUp;
};

const wait = (answerId: string) =>
  ledger.rows.push({
    id: `a-${answerId}`,
    workItemId: 'w27',
    workItemKey: 'WMR-27',
    workItemTitle: 'vcl',
    followUpId: 'f6',
    soreSpotId: 's1',
    kind: 'added',
    ref: answerId,
    world: 'sample',
    at: `2026-12-17T09:00:0${ledger.rows.length}Z`,
  });

const goAheads = () =>
  [...ledger.comments.values()].filter((lines) => /go ahead/.test(lines[0] ?? ''));

beforeEach(() => {
  ledger.rows = [];
  ledger.comments = new Map();
  seq = 0;
});

describe('telling waiting work to go ahead', () => {
  it('says it once, however many readings of the deployment follow', async () => {
    wait('answer-1');
    await settleWaiting([deployed('E6', '2026-12-17T08:00:00Z', 'Reported by GitHub Actions')]);
    // The same deployment, read back from Jira's records with Jira's own later date.
    await settleWaiting([deployed('E1', '2026-12-17T08:03:00Z')]);
    await settleWaiting([deployed('E6', '2026-12-17T08:00:00Z', 'Reported by GitHub Actions')]);
    expect(goAheads()).toHaveLength(1);
  });

  it('takes the work item off the list each time it waited, so it is not released again', async () => {
    wait('answer-1');
    await settleWaiting([deployed('E6', '2026-12-17T08:00:00Z')]);
    wait('answer-2');
    await settleWaiting([deployed('E6', '2026-12-17T09:30:00Z')]);
    await settleWaiting([deployed('E1', '2026-12-17T09:31:00Z')]);
    const released = ledger.rows.filter((row) => row.kind === 'released');
    expect(released).toHaveLength(2);
    // Waiting twice is told twice: once for each time.
    expect(goAheads()).toHaveLength(2);
  });

  it('uses one wording, whichever record showed the deployment', async () => {
    wait('answer-1');
    await settleWaiting([deployed('E1', '2026-12-17T08:00:00Z')]);
    wait('answer-2');
    await settleWaiting([deployed('E6', '2026-12-17T09:00:00Z', 'Reported by GitHub Actions')]);
    const firsts = goAheads().map((lines) => lines[0]);
    expect(firsts).toEqual([
      'WMR-6 was deployed to production on 17 December. This work can go ahead.',
      'WMR-6 was deployed to production on 17 December. This work can go ahead.',
    ]);
  });

  it('after a rollback tells it to stop, a new deployment tells it to go ahead again', async () => {
    wait('answer-1');
    await settleWaiting([deployed('E6', '2026-12-17T08:00:00Z')]);
    await settleWaiting([rolledBack('2026-12-17T08:30:00Z')]);
    await settleWaiting([deployed('E6', '2026-12-17T09:00:00Z')]);
    const stops = [...ledger.comments.values()].filter((lines) =>
      /rolled back/.test(lines[0] ?? ''),
    );
    expect(stops).toHaveLength(1);
    expect(goAheads()).toHaveLength(2);
  });
});
