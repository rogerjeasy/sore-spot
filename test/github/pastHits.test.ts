/**
 * Backfill's hits from history, piece by piece: the git log it reads, how it hashes an author,
 * which commits it keeps, and how it batches them for the bridge's own parser.
 */
import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  authorHash,
  CHANGES_PER_REQUEST,
  countedLine,
  hitBatches,
  hitLogArgs,
  historyDays,
  parseHitLog,
  pastChanges,
} from '../../github/src/pastHits.mjs';
import { extraKeyPattern } from '../../github/src/keys.mjs';
import { parseBridgeRequest } from '../../src/shared/bridge/protocol';

const REPOSITORY = 'acme/api';
const SECRET = 's'.repeat(64);
const ITEMS = [
  { key: 'FERN-15', commits: 2, paths: ['jobs/payouts.py', 'jobs/ledger.py'] },
  { ref: 'T216140', commits: 1, paths: ['vcl.pp'] },
];
const commit = (sha: string, message: string, paths: string[], author = 'ada@example.com') => ({
  sha: sha.repeat(40),
  time: 1_765_000_000,
  author,
  message,
  paths,
});

describe('the history it reads', () => {
  it('asks git for every commit since a time, merges left out, with time, author and files', () => {
    expect(hitLogArgs('2025-11-12T12:00:00.000Z', 5000)).toEqual([
      'log',
      '--since=2025-11-12T12:00:00.000Z',
      '--max-count=5000',
      '--no-merges',
      '--name-only',
      '--format=\x1e%H\x1f%ct\x1f%aE\x1f%B\x1d',
    ]);
    const log = '\x1eabc\x1f1765000000\x1fAda@Example.com\x1fTidy\n\x1d\n\njobs/a.py\njobs/b.py\n';
    expect(parseHitLog(log)).toEqual([
      {
        sha: 'abc',
        time: 1_765_000_000,
        author: 'Ada@Example.com',
        message: 'Tidy\n',
        paths: ['jobs/a.py', 'jobs/b.py'],
      },
    ]);
  });
  it('reads history-days as whole days, 400 by default, 1,000 at most, 0 for none', () => {
    expect([historyDays(''), historyDays('30'), historyDays('5000')]).toEqual([400, 30, 1000]);
    expect([historyDays('0'), historyDays('-3'), historyDays('soon')]).toEqual([0, 400, 400]);
  });
});

describe('who changed it', () => {
  it('keys the author’s hash with the pairing secret: never the email itself', () => {
    const hash = authorHash(SECRET, REPOSITORY, ' Ada@Example.com ');
    expect(hash).toBe(
      createHmac('sha256', SECRET).update('acme/api:ada@example.com').digest('hex'),
    );
    expect(authorHash(SECRET, 'ACME/API', 'ada@example.com')).toBe(hash);
    expect(authorHash(SECRET, 'acme/web', 'ada@example.com')).not.toBe(hash);
  });
  it('a public repository’s name is no key: a guessed email cannot be tested against the hash', () => {
    const guessed = createHash('sha256').update('acme/api:ada@example.com').digest('hex');
    expect(authorHash(SECRET, REPOSITORY, 'ada@example.com')).not.toBe(guessed);
    expect(authorHash('t'.repeat(64), REPOSITORY, 'ada@example.com')).not.toBe(
      authorHash(SECRET, REPOSITORY, 'ada@example.com'),
    );
  });
});

describe('which commits are past hits', () => {
  it('keeps commits that changed a known fix’s files, and only those files', () => {
    const changes = pastChanges(
      [commit('b', 'PAY-3 tidy the ledger', ['jobs/ledger.py', 'README.md', 'jobs/ledger.py'])],
      { items: ITEMS, repository: REPOSITORY, secret: SECRET },
    );
    expect(changes).toEqual([
      {
        sha: 'b'.repeat(40),
        at: '2025-12-06T05:46:40.000Z',
        author: authorHash(SECRET, REPOSITORY, 'ada@example.com'),
        paths: ['jobs/ledger.py'],
      },
    ]);
  });
  it('leaves out the fix commits themselves, sweeps, and commits with no known file', () => {
    const extra = extraKeyPattern('Bug: (T\\d+)');
    const sweep = Array.from({ length: 201 }, (_, i) => `f${i}.py`).concat('jobs/payouts.py');
    const changes = pastChanges(
      [
        commit('a', 'FERN-15 fix payouts', ['jobs/payouts.py']),
        commit('f', 'Faster VCL\n\nBug: T216140', ['vcl.pp']),
        commit('d', 'Reformat', sweep),
        commit('e', 'Docs', ['docs/a.md']),
        commit('c', 'Tidy, see FERN-99', ['vcl.pp']),
      ],
      { items: ITEMS, repository: REPOSITORY, secret: SECRET, extra },
    );
    expect(changes.map((change) => change.sha[0])).toEqual(['c']);
  });
  it('says what it counted in one line of counts', () => {
    expect(countedLine(36, 6, '2025-11-12')).toBe(
      'Counted 36 past changes to the files of 6 known fixes since 2025-11-12.',
    );
    expect(countedLine(1, 1, '2025-11-12')).toBe(
      'Counted 1 past change to the files of 1 known fix since 2025-11-12.',
    );
  });
});

describe('how they are sent', () => {
  it('sends at most 500 commits a request, each read by the bridge as sent', () => {
    const change = {
      sha: 'a'.repeat(40),
      at: '2026-12-01T00:00:00.000Z',
      author: 'b'.repeat(64),
      paths: ['jobs/payouts.py'],
    };
    const requests = hitBatches(REPOSITORY, Array(1100).fill(change));
    expect(requests.map((request) => request.changes.length)).toEqual([
      CHANGES_PER_REQUEST,
      CHANGES_PER_REQUEST,
      100,
    ]);
    for (const request of requests)
      expect(parseBridgeRequest(JSON.stringify(request))).toEqual(request);
  });
});
