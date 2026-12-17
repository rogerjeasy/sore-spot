/** An effect runs under one claim, is retried a few times, and then is failed for good. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  queries: [] as { query: string; params: readonly unknown[] }[],
  affected: 1,
  row: undefined as unknown,
  comments: 0,
  commentFails: false,
  queued: [] as Array<{ job: unknown; delay?: number }>,
  notifyError: undefined as string | undefined,
  notified: 0,
  snapshot: undefined as unknown,
  snapshots: [] as Array<{ name: string; value: unknown }>,
}));

vi.mock('../../src/backend/store/db', () => ({
  createMapper: () => (row: unknown) => row,
  execute: async (query: string, params: readonly unknown[]) => {
    db.queries.push({ query, params });
    return db.affected;
  },
  select: async () => [],
  selectOne: async () => db.row,
  insert: async () => true,
  limitTo: (rows: number) => ` LIMIT ${rows}`,
  newId: () => 'id',
  nowIso: () => '2026-12-16T00:00:00.000Z',
}));
vi.mock('../../src/backend/jira/comments', () => ({
  addCommentOnce: async () => {
    if (db.commentFails) throw new Error('Jira is busy');
    db.comments += 1;
  },
}));
vi.mock('../../src/backend/jira/writes', () => ({
  linkBlockedBy: async () => undefined,
  unlinkBlockedBy: async () => undefined,
  notifyAboutIssue: async () => {
    db.notified += 1;
    if (db.notifyError) throw new Error(db.notifyError);
  },
}));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSnapshot: async () => db.snapshot,
  writeSnapshot: async (name: string, value: unknown) => void db.snapshots.push({ name, value }),
}));
vi.mock('../../src/backend/jira/deployments', () => ({ submitDeployment: async () => undefined }));
vi.mock('../../src/backend/jobs/queue', () => ({
  enqueue: async (job: unknown, delay?: number) => void db.queued.push({ job, delay }),
}));

const { claimEffect, markEffectFailed, MAX_EFFECT_ATTEMPTS } =
  await import('../../src/backend/store/ledger/effects');
const { retryDelay, runEffect } = await import('../../src/backend/writer/effects');

const pending = (status = 'pending') => ({
  id: 'e1',
  kind: 'comment',
  status,
  attempts: 0,
  detail: { kind: 'comment', issueId: '10', lines: ['Go ahead'] },
});

beforeEach(() => {
  db.queries = [];
  db.affected = 1;
  db.comments = 0;
  db.commentFails = false;
  db.queued = [];
  db.notifyError = undefined;
  db.notified = 0;
  db.snapshot = undefined;
  db.snapshots = [];
});

describe('effects: one run at a time, and an end to retrying', () => {
  it('claims in one statement, from pending or from a dead run only', async () => {
    expect(await claimEffect('e1', new Date('2026-12-16T01:00:00.000Z'))).toBe(true);
    const [claim] = db.queries;
    expect(claim?.query).toContain("SET status = 'running'");
    expect(claim?.query).toContain("status = 'pending' OR (status = 'running' AND claimed_at < ?)");
    expect(claim?.params).toEqual(['2026-12-16T01:00:00.000Z', 'e1', '2026-12-16T00:45:00.000Z']);
  });

  it('does not write a comment when another run holds the claim', async () => {
    db.row = pending();
    db.affected = 0;
    await runEffect('e1');
    expect(db.comments).toBe(0);
  });

  it('writes once when it holds the claim, and never runs a failed effect', async () => {
    db.row = pending();
    await runEffect('e1');
    expect(db.comments).toBe(1);
    db.row = pending('failed');
    await runEffect('e1');
    expect(db.comments).toBe(1);
  });

  it('marks an effect failed for good on its last try, and pending before that', async () => {
    await markEffectFailed('e1', 'Jira said no');
    const [failed] = db.queries;
    expect(failed?.query).toMatch(/^UPDATE effect SET status = CASE WHEN attempts \+ 1 >= \?/);
    expect(failed?.query).toContain("THEN 'failed' ELSE 'pending' END");
    expect(failed?.params).toEqual([MAX_EFFECT_ATTEMPTS, 'Jira said no', 'e1']);
  });
});

describe('effects: a failed write is tried again soon', () => {
  it('queues the next try after a delay, longer each time', async () => {
    db.commentFails = true;
    db.row = { ...pending(), attempts: 1 };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await runEffect('e1');
    expect(db.queued).toEqual([{ job: { type: 'effect', effectId: 'e1' }, delay: retryDelay(2) }]);
    expect(retryDelay(1)).toBe(60);
    expect(retryDelay(2)).toBe(240);
    expect(retryDelay(4)).toBe(900);
  });

  it('queues nothing after the last try: it is failed for good', async () => {
    db.commentFails = true;
    db.row = { ...pending(), attempts: MAX_EFFECT_ATTEMPTS - 1 };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await runEffect('e1');
    expect(db.queued).toEqual([]);
  });

  it('queues nothing when the write succeeds', async () => {
    db.row = pending();
    await runEffect('e1');
    expect(db.comments).toBe(1);
    expect(db.queued).toEqual([]);
  });
});

describe('effects: outgoing email off is said once, and not retried', () => {
  const EMAIL_OFF =
    'Jira POST failed with 403: {"errorMessages":["Outgoing emails disabled."],"errors":{}}';
  const notify = () => ({
    id: 'e2',
    kind: 'notify',
    status: 'pending',
    attempts: 0,
    detail: { kind: 'notify', issueId: '10', subject: 'S', lines: ['L'] },
  });

  it('gives a digest email up at once, and remembers that email is off', async () => {
    db.row = notify();
    db.notifyError = EMAIL_OFF;
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await runEffect('e2');
    expect(db.queued).toEqual([]);
    const giveUp = db.queries.find((q) => q.query.includes("status = 'failed'"));
    expect(giveUp?.query).toMatch(/^UPDATE effect SET status = 'failed', attempts = attempts \+ 1/);
    expect(db.snapshots.map((each) => each.name)).toEqual(['email-off']);
  });

  it('while email is known to be off, sends no more digest emails', async () => {
    db.row = notify();
    db.snapshot = { at: new Date().toISOString() };
    await runEffect('e2');
    expect(db.notified).toBe(0);
    expect(db.queued).toEqual([]);
    expect(db.queries.some((q) => q.query.includes("status = 'failed'"))).toBe(true);
  });

  it('tries again a week later', async () => {
    db.row = notify();
    db.snapshot = { at: new Date(Date.now() - 7 * 86_400_000).toISOString() };
    await runEffect('e2');
    expect(db.notified).toBe(1);
  });
});
