import { describe, expect, it } from 'vitest';
import { BridgeRequestError, parseBridgeRequest } from '../../src/shared/bridge/protocol';
import {
  BRIDGE_HEADER,
  bridgeHeaders,
  FRESH_FOR_MS,
  isSignedBridgeBody,
  REMEMBER_FOR_SECONDS,
  replayKey,
  signBridgeBody,
} from '../../src/shared/bridge/signature';

const SECRET = 'a'.repeat(64);
const NOW = 1_800_000_000_000;
const BODY = JSON.stringify({ kind: 'check', repository: 'acme/api', paths: ['a.ts'] });

const signed = (change: { secret?: string; at?: number; body?: string } = {}) => {
  const timestamp = String(change.at ?? NOW);
  return {
    timestamp,
    signature: signBridgeBody(change.secret ?? SECRET, timestamp, BODY),
    body: change.body ?? BODY,
  };
};

describe('isSignedBridgeBody: the one trust rule', () => {
  it.each([
    ['valid and fresh', signed(), true],
    ['signed with the wrong secret', signed({ secret: 'b'.repeat(64) }), false],
    ['stale: older than five minutes', signed({ at: NOW - FRESH_FOR_MS - 1 }), false],
    ['just inside five minutes old', signed({ at: NOW - FRESH_FOR_MS }), true],
    ['from the future, beyond five minutes', signed({ at: NOW + FRESH_FOR_MS + 1 }), false],
    ['a little in the future (clock skew)', signed({ at: NOW + 1000 }), true],
    ['tampered body', signed({ body: BODY.replace('a.ts', 'b.ts') }), false],
    ['no signature', { ...signed(), signature: undefined }, false],
    ['no timestamp', { ...signed(), timestamp: undefined }, false],
    ['timestamp not a number', { ...signed(), timestamp: 'yesterday' }, false],
    ['signature not hex', { ...signed(), signature: 'z'.repeat(64) }, false],
    ['signature too short', { ...signed(), signature: 'ab' }, false],
    [
      'signature in upper case hex',
      { ...signed(), signature: signed().signature.toUpperCase() },
      false,
    ],
  ])('%s: %s', (_label, request, accepted) => {
    expect(isSignedBridgeBody(SECRET, request, NOW)).toBe(accepted);
  });

  it('a timestamp moved forward does not keep an old signature valid', () => {
    const original = signed({ at: NOW - FRESH_FOR_MS - 10 });
    expect(isSignedBridgeBody(SECRET, { ...original, timestamp: String(NOW) }, NOW)).toBe(false);
  });

  it('headers carry a timestamp and a signature the receiver accepts', () => {
    const headers = bridgeHeaders(SECRET, BODY, NOW);
    expect(
      isSignedBridgeBody(
        SECRET,
        {
          timestamp: headers[BRIDGE_HEADER.timestamp],
          signature: headers[BRIDGE_HEADER.signature],
          body: BODY,
        },
        NOW,
      ),
    ).toBe(true);
  });
});

describe('replay guard keys', () => {
  it('one key per signature, short and safe for KVS', () => {
    const one = replayKey(signed().signature);
    expect(one).toMatch(/^bridge-seen:[0-9a-f]{48}$/);
    expect(replayKey(signed().signature)).toBe(one);
    expect(replayKey(signed({ at: NOW + 1 }).signature)).not.toBe(one);
  });
  it('a signature is remembered at least as long as its request is fresh, both ways', () => {
    expect(REMEMBER_FOR_SECONDS * 1000).toBeGreaterThan(2 * FRESH_FOR_MS);
  });
});

describe('parseBridgeRequest: keeps only what a request may hold', () => {
  it('keeps the pull request, its head commit and whether an agent made it, all optional', () => {
    const base = { kind: 'check', repository: 'acme/app', paths: ['a.pp'], renames: [] };
    const read = (extra: object) =>
      parseBridgeRequest(JSON.stringify({ ...base, ...extra })) as Record<string, unknown>;
    expect(read({ pullRequest: 9, headSha: 'DEADBEEF1', byAgent: true })).toMatchObject({
      pullRequest: 9,
      headSha: 'deadbeef1',
      byAgent: true,
    });
    const older = read({});
    expect(older.pullRequest).toBeUndefined();
    expect(older.headSha).toBeUndefined();
    expect(older.byAgent).toBeUndefined();
    expect(read({ byAgent: 'unknown', batches: 3 })).toMatchObject({
      byAgent: 'unknown',
      batches: 3,
    });
    expect(read({ batch: 2, batches: 3 })).toMatchObject({ batch: 2, batches: 3 });
    expect(read({ batch: 4, batches: 3 }).batch).toBeUndefined();
    expect(read({ batch: 2 }).batch).toBeUndefined();
    const odd = read({ pullRequest: -1, headSha: 'not a sha', byAgent: 'yes', batches: 0 });
    expect(odd.batches).toBeUndefined();
    expect(odd.pullRequest).toBeUndefined();
    expect(odd.headSha).toBeUndefined();
    expect(odd.byAgent).toBeUndefined();
    const answer = parseBridgeRequest(
      JSON.stringify({
        ...base,
        kind: 'answer',
        workItemKey: 'OPS-1',
        soreSpotId: 's1',
        answer: 'not_affected',
        reason: 'docs',
        pullRequest: 4,
        byAgent: 'unknown',
      }),
    );
    // The card's answer is checked as the merge check checks the pull request.
    expect(answer).toMatchObject({ pullRequest: 4, byAgent: 'unknown' });
  });
  it('reads every repository in one canonical spelling, owner/name in lower case', () => {
    for (const repository of [
      'Acme/API.git',
      'https://github.com/acme/api/',
      'git@github.com:acme/api.git',
    ])
      for (const kind of ['check', 'fix_files', 'deployment'])
        expect(
          (
            parseBridgeRequest(
              JSON.stringify({
                kind,
                repository,
                paths: ['a.ts'],
                renames: [],
                pullRequestId: 4,
                keys: ['OPS-1'],
                state: 'successful',
                environment: { name: 'production', type: 'production' },
                pipeline: { provider: 'GitHub Actions', name: 'Deploy', runId: 3 },
              }),
            ) as { repository: string }
          ).repository,
        ).toBe('acme/api');
  });
  it('reads a check', () => {
    const request = parseBridgeRequest(
      JSON.stringify({
        kind: 'check',
        repository: ' acme/api ',
        paths: ['a.ts', '', 7, 'b.ts'],
        renames: [{ from: 'x', to: 'y' }, { from: 'same', to: 'same' }, { from: 'only' }],
        workItemKey: 'OPS-1',
        accountId: '557058:f58131cb-b67d-43c7-b30d-6b58d40bd077',
        extra: 'ignored',
      }),
    );
    expect(request).toEqual({
      kind: 'check',
      repository: 'acme/api',
      paths: ['a.ts', 'b.ts'],
      renames: [{ from: 'x', to: 'y' }],
      workItemKey: 'OPS-1',
      accountId: '557058:f58131cb-b67d-43c7-b30d-6b58d40bd077',
    });
  });
  it.each([
    ['a plain account id', '5b10ac8d82e05b22cc7d4ef5', '5b10ac8d82e05b22cc7d4ef5'],
    ['an id with spaces and quotes', 'abc" OR 1=1', undefined],
    ['an id with a path', '../admin', undefined],
    ['no id', undefined, undefined],
    ['not a string', 42, undefined],
  ])('account id: %s', (_label, accountId, kept) => {
    const request = parseBridgeRequest(
      JSON.stringify({ kind: 'check', repository: 'r', paths: [], accountId }),
    );
    expect(request.kind === 'check' ? request.accountId : 'not a check').toBe(kept);
  });
  it('reads an answer, and refuses one without a reason or a known kind', () => {
    const base = {
      kind: 'answer',
      repository: 'r',
      paths: [],
      workItemKey: 'OPS-2',
      soreSpotId: 's',
      reason: 'safe',
    };
    expect(parseBridgeRequest(JSON.stringify({ ...base, answer: 'waiting' }))).toMatchObject({
      answer: 'waiting',
    });
    expect(() => parseBridgeRequest(JSON.stringify({ ...base, answer: 'yolo' }))).toThrow(
      BridgeRequestError,
    );
    expect(() =>
      parseBridgeRequest(JSON.stringify({ ...base, answer: 'waiting', reason: ' ' })),
    ).toThrow(/reason/);
  });
  it('reads a merged pull request, keeping only real work item keys', () => {
    const request = parseBridgeRequest(
      JSON.stringify({
        kind: 'fix_files',
        repository: 'r',
        paths: ['a.ts'],
        pullRequestId: 12,
        title: 't',
        link: 'javascript:alert(1)',
        keys: ['ops-1', 'OPS-1', 'nope', 'OPS-0'],
      }),
    );
    expect(request).toMatchObject({
      kind: 'fix_files',
      pullRequestId: 12,
      keys: ['OPS-1'],
      link: undefined,
    });
  });
  it.each([
    ['not JSON', 'nope', /not a JSON object/],
    ['an array', '[1]', /bridge accepts/],
    ['an unknown kind', '{"kind":"delete_everything"}', /bridge accepts/],
    ['no repository', '{"kind":"check","paths":[]}', /repository/],
    [
      'a bad pull request id',
      '{"kind":"fix_files","repository":"r","pullRequestId":-1}',
      /pull request/,
    ],
  ])('refuses %s', (_label, body, message) => {
    expect(() => parseBridgeRequest(body)).toThrow(message);
  });
  it('reads a deployment, keeping only what a pipeline may say', () => {
    const request = parseBridgeRequest(
      JSON.stringify({
        kind: 'deployment',
        repository: 'acme/app',
        paths: ['ignored.ts'],
        accountId: '5b10ac8d82e05b22cc7d4ef5',
        keys: ['fern-15', 'FERN-15', 'nope'],
        state: 'successful',
        environment: { name: ' Production ', type: 'production' },
        pipeline: {
          provider: 'GitHub Actions',
          name: 'workflow Deploy',
          runId: 9_876_543_210,
          runNumber: 42,
          link: 'https://github.com/acme/app/actions/runs/9876543210',
        },
        commit: 'ABCDEF1234567',
        rollbackOf: 3,
      }),
    );
    expect(request).toEqual({
      kind: 'deployment',
      repository: 'acme/app',
      keys: ['FERN-15'],
      state: 'successful',
      environment: { name: 'Production', type: 'production' },
      pipeline: {
        provider: 'GitHub Actions',
        name: 'workflow Deploy',
        runId: 9_876_543_210,
        runNumber: 42,
        link: 'https://github.com/acme/app/actions/runs/9876543210',
      },
      commit: 'abcdef1234567',
    });
    // A deployment takes nothing back: only a rollback names a run.
    expect(
      request.kind === 'deployment' && 'rollbackOf' in request ? request.rollbackOf : 'none',
    ).toBe(undefined);
  });
  it('a rollback may leave out the run it takes back: Sore Spot finds it', () => {
    const request = parseBridgeRequest(
      JSON.stringify({
        kind: 'deployment',
        repository: 'acme/app',
        keys: ['WMR-6'],
        state: 'rolled_back',
        environment: { name: 'production', type: 'production' },
        pipeline: { name: 'workflow Deploy', runId: 77 },
      }),
    );
    expect(request).toMatchObject({
      kind: 'deployment',
      state: 'rolled_back',
      rollbackOf: undefined,
    });
  });
  it('a deployment names an unknown environment type as unmapped, and drops odd fields', () => {
    const request = parseBridgeRequest(
      JSON.stringify({
        kind: 'deployment',
        repository: 'r',
        keys: ['OPS-1'],
        state: 'rolled_back',
        rollbackOf: 5,
        environment: { name: 'eu', type: 'moon' },
        pipeline: { name: 'deploy', runId: 7, runNumber: -1, link: 'http://plain' },
        commit: 'not a sha',
      }),
    );
    expect(request).toMatchObject({
      state: 'rolled_back',
      rollbackOf: 5,
      environment: { name: 'eu', type: 'unmapped' },
      pipeline: { provider: 'A pipeline', runId: 7, runNumber: undefined, link: undefined },
      commit: undefined,
    });
  });
  it.each([
    ['no work item', { keys: [] }, /work item/],
    ['an unknown state', { state: 'deployed' }, /successful or rolled_back/],
    ['no run', { pipeline: { name: 'deploy' } }, /pipeline run/],
    ['a run that is not a whole number', { pipeline: { name: 'd', runId: '12' } }, /pipeline run/],
    ['no pipeline name', { pipeline: { runId: 3 } }, /pipeline/],
    ['no environment', { environment: {} }, /environment/],
  ])('refuses a deployment with %s', (_label, change, message) => {
    const base = {
      kind: 'deployment',
      repository: 'r',
      keys: ['OPS-1'],
      state: 'successful',
      environment: { name: 'production', type: 'production' },
      pipeline: { name: 'deploy', runId: 3 },
    };
    expect(() => parseBridgeRequest(JSON.stringify({ ...base, ...change }))).toThrow(message);
  });
  it('a ping is a ping', () => {
    expect(parseBridgeRequest('{"kind":"ping","anything":1}')).toEqual({ kind: 'ping' });
  });
});

describe('parseBridgeRequest: past commits', () => {
  const parse = (body: object) => parseBridgeRequest(JSON.stringify(body));
  it('keeps keys, other trackers’ ids and their files, and drops the rest', () => {
    const request = parse({
      kind: 'backfill',
      repository: 'acme/api',
      accountId: '5b10ac8d82e05b22cc7d4ef5',
      items: [
        { key: 'fern-15', paths: ['a.ts', 'a.ts', 'b.ts'], commits: 3 },
        { ref: 'T216140', paths: ['c.pp'] },
        { ref: 'not an id!', paths: ['d.ts'] },
        { ref: 'varnish', paths: ['e.pp'] },
        { ref: '216140', paths: ['f.pp'] },
        { key: 'FERN-16', paths: [] },
        'nonsense',
      ],
    });
    expect(request).toEqual({
      kind: 'backfill',
      repository: 'acme/api',
      items: [
        { key: 'FERN-15', paths: ['a.ts', 'b.ts'], commits: 3 },
        { ref: 'T216140', paths: ['c.pp'], commits: 1 },
      ],
    });
  });
  it('keeps at most 50 files a key, and refuses more than 25 keys a request', () => {
    const paths = Array.from({ length: 80 }, (_, index) => `f${index}.ts`);
    const one = parse({ kind: 'backfill', repository: 'r', items: [{ key: 'A1-1', paths }] });
    expect(one.kind === 'backfill' && one.items[0]?.paths).toHaveLength(50);
    const items = Array.from({ length: 26 }, (_, index) => ({ key: `AB-${index + 1}`, paths }));
    expect(() => parse({ kind: 'backfill', repository: 'r', items })).toThrow(BridgeRequestError);
    expect(() => parse({ kind: 'backfill', repository: 'r' })).toThrow(/names no commits/);
  });
});

describe('parseBridgeRequest: the backfill preflight', () => {
  const parse = (body: object) => parseBridgeRequest(JSON.stringify(body));
  it('keeps real keys and ids, each once', () => {
    expect(
      parse({
        kind: 'backfill_keys',
        repository: 'acme/api',
        keys: ['fern-15', 'FERN-15', 'UTF', 'nope'],
        refs: ['T216140', 'T216140', 'not an id!'],
      }),
    ).toEqual({
      kind: 'backfill_keys',
      repository: 'acme/api',
      keys: ['FERN-15'],
      refs: ['T216140'],
    });
  });
  it('takes 2,000 keys and ids a request, and no more', () => {
    const keys = Array.from({ length: 1500 }, (_, index) => `AB-${index + 1}`);
    const refs = Array.from({ length: 500 }, (_, index) => `T${index + 1}`);
    const asked = parse({ kind: 'backfill_keys', repository: 'r', keys, refs });
    expect(asked.kind === 'backfill_keys' && asked.keys.length + asked.refs.length).toBe(2000);
    expect(() =>
      parse({ kind: 'backfill_keys', repository: 'r', keys, refs: [...refs, 'T9999'] }),
    ).toThrow(/at most 2000 keys/);
  });
});

describe('parseBridgeRequest: hits from history', () => {
  const parse = (body: object) => parseBridgeRequest(JSON.stringify(body));
  const SHA = 'ab'.repeat(20);
  const AUTHOR = 'cd'.repeat(32);
  it('keeps a commit’s id, time, hashed author and files, and nothing else', () => {
    const request = parse({
      kind: 'backfill_hits',
      repository: 'acme/api',
      changes: [
        {
          sha: SHA.toUpperCase(),
          at: '2026-11-30T10:00:00+01:00',
          author: AUTHOR,
          paths: ['a.ts', 'a.ts', 'b.ts'],
          message: 'secret plans',
          email: 'ada@example.com',
        },
        { sha: 'abc123', at: '2026-11-30T10:00:00Z', author: AUTHOR, paths: ['a.ts'] },
        { sha: SHA, at: '2026-11-30T10:00:00Z', author: 'ada@example.com', paths: ['a.ts'] },
        { sha: SHA, at: 'yesterday-ish', author: AUTHOR, paths: ['a.ts'] },
        { sha: SHA, at: '2026-11-30T10:00:00Z', author: AUTHOR, paths: [] },
        'nonsense',
      ],
    });
    expect(request).toEqual({
      kind: 'backfill_hits',
      repository: 'acme/api',
      changes: [
        { sha: SHA, at: '2026-11-30T09:00:00.000Z', author: AUTHOR, paths: ['a.ts', 'b.ts'] },
      ],
    });
  });
  it('takes 500 commits a request and 50 files a commit, and refuses more commits', () => {
    const paths = Array.from({ length: 80 }, (_, index) => `f${index}.ts`);
    const change = { sha: SHA, at: '2026-11-30T10:00:00Z', author: AUTHOR, paths };
    const full = parse({
      kind: 'backfill_hits',
      repository: 'r',
      changes: Array(500).fill(change),
    });
    expect(full.kind === 'backfill_hits' && full.changes).toHaveLength(500);
    expect(full.kind === 'backfill_hits' && full.changes[0]?.paths).toHaveLength(50);
    expect(() =>
      parse({ kind: 'backfill_hits', repository: 'r', changes: Array(501).fill(change) }),
    ).toThrow(/at most 500 past commits/);
    expect(() => parse({ kind: 'backfill_hits', repository: 'r' })).toThrow(/names no commits/);
  });
});
