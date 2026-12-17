/**
 * Hits from history in the core: which past commits hit which sore spots, and what that does
 * to the ranking on a real site's first day, before any pull request or agent has been checked.
 */
import { describe, expect, it } from 'vitest';
import type { HitPlace } from '../../src/core/historyHits';
import { historyChangeKey, planHistoryHits } from '../../src/core/historyHits';
import { countPressure } from '../../src/core/pressure';
import { rankFollowUps } from '../../src/core/ranking';
import type { HistoryChange } from '../../src/shared/bridge/protocol';
import { historyNote } from '../../src/shared/historyWords';
import { whyFirstLine } from '../../src/shared/pressureWords';
import type { FollowUpPressure } from '../../src/shared/views/pressure';

const NOW = new Date('2026-12-17T12:00:00.000Z');
const REPOSITORY = 'acme/payments';
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

const place = (id: string, soreSpotId: string, path: string, more: Partial<HitPlace> = {}) => ({
  id,
  soreSpotId,
  kind: 'file',
  status: 'approved',
  repository: REPOSITORY,
  path,
  ...more,
});
const change = (sha: string, days: number, author: string, paths: string[]): HistoryChange => ({
  sha: sha.repeat(40),
  at: daysAgo(days),
  author: author.repeat(64),
  paths,
});
const plan = (changes: HistoryChange[], places: HitPlace[], singleRepository = true) =>
  planHistoryHits({
    changes,
    repository: REPOSITORY,
    singleRepository,
    soreSpots: [
      { id: 'payouts', occurredAt: daysAgo(200) },
      { id: 'ledger', occurredAt: daysAgo(200) },
    ],
    places,
    firstLiveHit: new Map(),
    now: NOW,
  });

describe('planHistoryHits', () => {
  it('one commit hits one sore spot once, through the first file that holds it', () => {
    const { hits, ignored } = plan(
      [change('a', 3, 'p', ['./jobs/payouts.py', 'jobs/retry.py', 'README.md'])],
      [
        place('e1', 'payouts', 'jobs/payouts.py'),
        place('e2', 'payouts', 'jobs/retry.py', { status: 'proposed', repository: undefined }),
        place('e3', 'ledger', 'jobs/retry.py', { status: 'proposed' }),
      ],
    );
    expect(ignored).toBe(0);
    expect(hits).toEqual([
      {
        soreSpotId: 'payouts',
        changeKey: historyChangeKey('a'.repeat(40)),
        author: 'p'.repeat(64),
        at: daysAgo(3),
        entryId: 'e1',
        place: 'jobs/payouts.py',
      },
      expect.objectContaining({ soreSpotId: 'ledger', entryId: 'e3' }),
    ]);
  });
  it('a service, a removed place or another repository’s file is never hit', () => {
    const { hits, ignored } = plan(
      [change('a', 3, 'p', ['jobs/payouts.py'])],
      [
        place('e1', 'payouts', 'jobs/payouts.py', { status: 'removed' }),
        place('e2', 'payouts', 'jobs/payouts.py', { repository: 'acme/web' }),
        place('e3', 'ledger', 'jobs/payouts.py', { kind: 'service' }),
      ],
    );
    expect([hits, ignored]).toEqual([[], 1]);
  });
  it('a file whose place names its repository by name alone is hit only from a single-repository pairing', () => {
    const bare = [place('e1', 'payouts', 'jobs/payouts.py', { repository: 'payments' })];
    const commits = [change('a', 3, 'p', ['jobs/payouts.py'])];
    expect(plan(commits, bare, true).hits).toHaveLength(1);
    expect(plan(commits, bare, false).hits).toHaveLength(0);
  });
});

/** A real site's board the day Sore Spot is installed: two follow-ups, nothing checked yet. */
function dayOneBoard(changes: HistoryChange[]): FollowUpPressure[] {
  const { hits } = plan(changes, [
    place('e1', 'payouts', 'jobs/payouts.py'),
    place('e2', 'ledger', 'jobs/ledger.py'),
  ]);
  const touches = hits.map((hit) => ({
    soreSpotId: hit.soreSpotId,
    changeKey: hit.changeKey,
    actorKind: 'person' as const,
    actorHash: `site:${hit.author}`,
    surface: 'history',
    at: hit.at,
  }));
  const rows = [
    { id: 'OPS-7', soreSpotId: 'ledger', ageDays: 300 },
    { id: 'OPS-9', soreSpotId: 'payouts', ageDays: 120 },
  ].map(({ id, soreSpotId, ageDays }) => ({
    ...countPressure({ soreSpotIds: [soreSpotId], touches, answers: [], workWaiting: 0, now: NOW }),
    id,
    ageDays,
    cameBack: 0,
    createdAt: daysAgo(ageDays),
    followUp: { id, key: id, title: id },
  }));
  return rankFollowUps(rows) as unknown as FollowUpPressure[];
}

describe('on a real site’s first day', () => {
  it('without history every follow-up is hit 0 times, and the oldest ranks first', () => {
    const board = dayOneBoard([]);
    expect(board.map((row) => [row.followUp.key, row.runInto])).toEqual([
      ['OPS-7', 0],
      ['OPS-9', 0],
    ]);
    expect(whyFirstLine(board)).toBe(
      'It has been open 10 months, longer than any other follow-up.',
    );
    expect(historyNote(board[0]?.fromHistory)).toBe('');
  });
  it('with history, the follow-up whose code past changes hit most ranks first, by N people', () => {
    const board = dayOneBoard([
      change('1', 2, 'a', ['jobs/payouts.py']),
      change('2', 5, 'b', ['jobs/payouts.py', 'jobs/ledger.py']),
      change('3', 9, 'a', ['jobs/payouts.py']),
      change('4', 12, 'c', ['jobs/payouts.py']),
      change('5', 45, 'd', ['jobs/ledger.py']), // outside the 30-day window
    ]);
    const [first, second] = board;
    expect(first?.followUp.key).toBe('OPS-9');
    expect([first?.runInto, first?.byPeople, first?.fromHistory]).toEqual([4, 3, 4]);
    expect([second?.runInto, second?.fromHistory]).toEqual([1, 1]);
    expect(whyFirstLine(board)).toBe(
      'Changes hit its code 4 times in 30 days, more than any other follow-up.',
    );
    expect(historyNote(first?.fromHistory)).toBe(
      'Includes 4 past changes read from git history by backfill.',
    );
  });
});
