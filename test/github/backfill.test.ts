/**
 * Mode backfill, run with a git and a Sore Spot that are not real: which keys it reads from
 * commit messages, which files it keeps, how it groups and batches them, what a dry run says,
 * and that every request it sends is signed and read by the bridge's own parser.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { ATTEMPTS, batches, ITEMS_PER_REQUEST, sendWithRetry } from '../../github/src/backfill.mjs';
import {
  DEFAULT_IGNORE,
  FILES_PER_KEY,
  globToRegExp,
  groupCommits,
  ignoreTest,
  logArgs,
  parseLog,
  toItem,
} from '../../github/src/history.mjs';
import {
  BridgeNotAccepted,
  BridgeRefused,
  BridgeUnreachable,
  callBridge,
} from '../../github/src/bridge.mjs';
import { readInputs } from '../../github/src/context.mjs';
import { IDS_PER_PREFLIGHT, preflightBatches } from '../../github/src/preflight.mjs';
import { extraKeyPattern, keysIn, refsIn } from '../../github/src/keys.mjs';
import { runMode } from '../../github/src/modes.mjs';
import { parseBridgeRequest } from '../../src/shared/bridge/protocol';
import { isSignedBridgeBody } from '../../src/shared/bridge/signature';

describe('keys in commit messages', () => {
  it.each([
    ['Fix FERN-15: payouts ran twice', ['FERN-15']],
    ['Encode as UTF-8, hash with SHA-256, dates in ISO-8601', []],
    ['Patch CVE-2021-44228 (log4j)', []],
    ['Build for X86-64 and RFC-7231 caching', []],
    ['GPL-3 licence', []],
    ['A-1 is too short a project, OPS-3 is a key', ['OPS-3']],
    ['FERN-15x and FERN-0 and FERN-012 are not keys', []],
    ['branch feature-FERN-16 and fern/FERN-17-payouts', ['FERN-16', 'FERN-17']],
    ['PAY2-9 has a digit in its project', ['PAY2-9']],
  ])('%j names %j', (message, keys) => {
    expect(keysIn([message])).toEqual(keys);
  });
});

describe('extra-key-pattern', () => {
  it('reads another tracker’s ids with its one capture group', () => {
    const pattern = extraKeyPattern('Bug: (T\\d+)');
    expect(refsIn('Do it\n\nBug: T216140\nBug: T216140\nBug: T1', pattern)).toEqual([
      'T216140',
      'T1',
    ]);
    expect(refsIn('anything', undefined)).toEqual([]);
    expect(extraKeyPattern('')).toBeUndefined();
  });
  it('says plainly when the pattern is no good', () => {
    expect(() => extraKeyPattern('T\\d+')).toThrow(/one capture group/);
    expect(() => extraKeyPattern('(unclosed')).toThrow(/not a regular expression/);
  });
});

describe('which files are kept', () => {
  it.each([
    ['*.lock', 'yarn.lock', true],
    ['*.lock', 'deep/in/Gemfile.lock', true],
    ['**/vendor/**', 'vendor/lib/a.go', true],
    ['**/vendor/**', 'src/vendor/a.go', true],
    ['**/vendor/**', 'src/vendored.go', false],
    ['dist/**', 'dist/app.js', true],
    ['dist/**', 'src/dist/app.js', false],
    ['modules/*/files/**', 'modules/gerrit/files/a/b.sh', true],
    ['modules/*/files/**', 'modules/gerrit/manifests/init.pp', false],
    ['a?c.txt', 'abc.txt', true],
    ['a.c', 'abc', false],
  ])('%s matches %s: %s', (glob, path, matched) => {
    expect(globToRegExp(glob).test(path)).toBe(matched);
  });
  it('leaves out lock files, vendored and built code by default', () => {
    const noise = ignoreTest(DEFAULT_IGNORE);
    expect(['package-lock.json', 'node_modules/x/i.js', 'app.min.js'].every(noise)).toBe(true);
    expect(noise('modules/varnish/manifests/instance.pp')).toBe(false);
  });
});

const LOG = [
  '\x1eaaa\x1fFERN-15 fix payouts\n\nAlso FERN-16\n\x1d\n\njobs/payouts.py\npackage-lock.json\n',
  '\x1ebbb\x1fRefactor\n\x1d\n\njobs/payouts.py\n',
  '\x1eccc\x1fVCL: test every cluster\n\nBug: T216140\n\x1d\n\nmodules/varnish/manifests/wikimedia_vcl.pp\ngone.pp\n',
  '\x1eddd\x1fFERN-15 follow-up\n\x1d\n\njobs/payouts.py\njobs/ledger.py\n',
].join('');

describe('reading the history', () => {
  it('asks git for every commit since the date, merges against their first parent', () => {
    expect(logArgs('3 years ago', 5000)).toEqual([
      'log',
      '--since=3 years ago',
      '--max-count=5000',
      '--diff-merges=first-parent',
      '--name-only',
      '--format=\x1e%H\x1f%B\x1d',
    ]);
  });
  it('parses each commit, its message and its files', () => {
    const commits = parseLog(LOG);
    expect(commits).toHaveLength(4);
    expect(commits[0]).toEqual({
      sha: 'aaa',
      message: 'FERN-15 fix payouts\n\nAlso FERN-16\n',
      paths: ['jobs/payouts.py', 'package-lock.json'],
    });
  });
  it('groups files by key, keeps only files still there and not noise, most changed first', () => {
    const tracked = new Set(['jobs/payouts.py', 'jobs/ledger.py', 'package-lock.json']);
    tracked.add('modules/varnish/manifests/wikimedia_vcl.pp');
    const noise = ignoreTest(DEFAULT_IGNORE);
    const { groups } = groupCommits(parseLog(LOG), {
      keep: (path) => tracked.has(path) && !noise(path),
      extra: extraKeyPattern('Bug: (T\\d+)'),
    });
    expect(groups.map(toItem)).toEqual([
      { key: 'FERN-15', commits: 2, paths: ['jobs/payouts.py', 'jobs/ledger.py'] },
      { key: 'FERN-16', commits: 1, paths: ['jobs/payouts.py'] },
      { ref: 'T216140', commits: 1, paths: ['modules/varnish/manifests/wikimedia_vcl.pp'] },
    ]);
  });
  it('leaves out a commit naming many keys, or changing very many files', () => {
    const many = { sha: 'x', message: 'AB-1 AB-2 AB-3 AB-4 AB-5 AB-6', paths: ['a.ts'] };
    const sweep = {
      sha: 'y',
      message: 'AB-7 reformat',
      paths: Array.from({ length: 201 }, (_, i) => `f${i}.ts`),
    };
    const { groups, skipped } = groupCommits([many, sweep], { keep: () => true });
    expect(groups).toEqual([]);
    expect(skipped).toBe(2);
  });
  it('sends at most 50 files a key, and 25 keys a request', () => {
    const files = new Map(Array.from({ length: 70 }, (_, i) => [`f${i}.ts`, 1]));
    expect(toItem({ key: 'AB-1', commits: 1, files }).paths).toHaveLength(FILES_PER_KEY);
    const items = Array.from({ length: 60 }, (_, i) => ({
      key: `AB-${i + 1}`,
      commits: 1,
      paths: ['a.ts'],
    }));
    const requests = batches('acme/api', items);
    expect(requests.map((request) => request.items.length)).toEqual([
      ITEMS_PER_REQUEST,
      ITEMS_PER_REQUEST,
      10,
    ]);
    for (const request of requests)
      expect(parseBridgeRequest(JSON.stringify(request))).toMatchObject({ kind: 'backfill' });
  });
});

const world = {
  sent: [] as Array<Record<string, unknown>>,
  /** Queued answers, in order; null takes Sore Spot's ordinary answer. */
  replies: [] as unknown[],
  log: [] as string[],
  summary: [] as string[],
  slept: [] as number[],
  shallow: false,
  known: [] as string[],
};

const TRACKED = ['jobs/payouts.py', 'jobs/ledger.py', 'modules/varnish/manifests/wikimedia_vcl.pp'];

/** Sore Spot's answer: it knows the keys and ids in world.known. */
function replyTo(request: Record<string, unknown>) {
  if (request.kind !== 'backfill_keys')
    return { kind: 'backfill', keysSeen: 2, matched: 1, filesProposed: 2, ignored: 1 };
  const keys = (request.keys as string[]).filter((key) => world.known.includes(key));
  const refs = (request.refs as string[]).filter((ref) => world.known.includes(ref));
  const asked = (request.keys as string[]).length + (request.refs as string[]).length;
  return { kind: 'backfill_keys', asked, keys, refs };
}

function fakeGit(args: string[]): string {
  if (args[0] === 'rev-parse') return world.shallow ? 'true\n' : 'false\n';
  if (args[0] === 'ls-files') return `${TRACKED.join('\0')}\0`;
  if (args[0] === 'log') return LOG;
  throw new Error(`unexpected git ${args.join(' ')}`);
}

function deps(env: Record<string, string>, bridge?: (request: object) => Promise<unknown>) {
  return {
    inputs: readInputs({
      'INPUT_BRIDGE-URL': 'https://bridge.test/x?pairing=0123456789abcdef',
      'INPUT_BRIDGE-SECRET': 's'.repeat(64),
      INPUT_MODE: 'backfill',
      ...env,
    }),
    run: {
      repository: 'ada/operations-puppet',
      sha: 'abc',
      serverUrl: 'https://github.com',
      workflow: 'Backfill',
      runId: 9,
    },
    event: {},
    gh: {},
    bridge:
      bridge ??
      (async (request: Record<string, unknown>) => {
        world.sent.push(request);
        const reply = world.replies.shift() ?? replyTo(request);
        if (reply instanceof Error) throw reply;
        return reply;
      }),
    log: {
      info: (text: string) => world.log.push(text),
      notice: (text: string) => world.log.push(`notice: ${text}`),
      warning: (text: string) => world.log.push(`warning: ${text}`),
      error: (text: string) => world.log.push(`error: ${text}`),
    },
    setOutput: () => undefined,
    summary: (markdown: string) => world.summary.push(markdown),
    git: fakeGit,
    sleep: async (ms: number) => {
      world.slept.push(ms);
    },
  } as never;
}

beforeEach(() => {
  world.sent = [];
  world.replies = [];
  world.log = [];
  world.summary = [];
  world.slept = [];
  world.shallow = false;
  world.known = ['FERN-15', 'T216140'];
});

describe('mode backfill', () => {
  const WIKIMEDIA = {
    'INPUT_EXTRA-KEY-PATTERN': 'Bug: (T\\d+)',
    INPUT_REPOSITORY: 'wikimedia/operations-puppet',
  };

  it('asks which keys Sore Spot knows, then sends files for those only', async () => {
    expect(await runMode(deps(WIKIMEDIA))).toBe(0);
    expect(world.sent).toEqual([
      {
        kind: 'backfill_keys',
        repository: 'wikimedia/operations-puppet',
        keys: ['FERN-15', 'FERN-16'],
        refs: ['T216140'],
      },
      {
        kind: 'backfill',
        repository: 'wikimedia/operations-puppet',
        items: [
          { key: 'FERN-15', commits: 2, paths: ['jobs/payouts.py', 'jobs/ledger.py'] },
          { ref: 'T216140', commits: 1, paths: ['modules/varnish/manifests/wikimedia_vcl.pp'] },
        ],
      },
    ]);
    const summary = world.summary.join('\n');
    expect(summary).toMatch(/### Sore Spot: past commits/);
    expect(summary).toMatch(
      / in ada\/operations-puppet \(known to Sore Spot as wikimedia\/operations-puppet\):/,
    );
    expect(summary).toMatch(/3 keys name files still in the repository/);
    expect(summary).toMatch(/2 of 3 keys are known to Sore Spot/);
    expect(world.log.join('\n')).toMatch(/2 of 3 keys are known to Sore Spot/);
    expect(summary).toMatch(/1 named a sore spot Sore Spot knows, and 2 files were proposed/);
    expect(summary).toMatch(/\| T216140 \| 1 \| 1 \|/);
  });
  it('the summary says first what was sent, in counts, and folds the history away', async () => {
    expect(await runMode(deps(WIKIMEDIA))).toBe(0);
    const summary = world.summary.join('\n');
    const sent = summary.indexOf('**Sent to Sore Spot: 2 keys, 3 files.**');
    expect(sent).toBeGreaterThan(summary.indexOf('### Sore Spot: past commits'));
    expect(sent).toBeLessThan(summary.indexOf('Read '));
    expect(summary).toContain(
      '<details><summary>Keys in this history: the 3 busiest of 3, sent or not</summary>\n\n| Key |',
    );
    expect(summary.indexOf('<details>')).toBeGreaterThan(summary.indexOf('2 files were proposed'));
    expect(summary.trimEnd().endsWith('</details>')).toBe(true);
    expect(summary).toMatch(/Which keys were sent is not listed/);
    expect(world.log).toContain('Sent to Sore Spot: 2 keys, 3 files.');
  });
  it('a dry run, or no key known, keeps the table open and says nothing was sent', async () => {
    world.known = [];
    expect(await runMode(deps(WIKIMEDIA))).toBe(0);
    const summary = world.summary.join('\n');
    expect(summary).not.toContain('<details>');
    expect(summary).not.toContain('Sent to Sore Spot');
    expect(summary).toMatch(/Nothing to send\.\n\n\| Key \| Commits \| Files \| Most changed \|/);
  });
  it('stopped part way, it counts only what was sent', async () => {
    world.replies = [null, new BridgeRefused('No.')];
    expect(await runMode(deps(WIKIMEDIA))).toBe(1);
    expect(world.summary.join('\n')).not.toContain('Sent to Sore Spot');
    expect(world.log).toContain('Sent to Sore Spot: 0 keys, 0 files.');
  });
  it('sends no files at all when Sore Spot knows none of the keys', async () => {
    world.known = [];
    expect(await runMode(deps(WIKIMEDIA))).toBe(0);
    expect(world.sent.map((request) => request.kind)).toEqual(['backfill_keys']);
    expect(world.summary.join('\n')).toMatch(
      /0 of 3 keys are known to Sore Spot[\s\S]*Nothing to send/,
    );
  });
  it('an older Sore Spot that cannot check keys first gets every key, as before', async () => {
    world.replies = [
      new BridgeRefused(
        'The bridge accepts a ping, a check, an answer, a merged pull request’s files, past commits’ files and a deployment only.',
      ),
    ];
    expect(await runMode(deps(WIKIMEDIA))).toBe(0);
    expect(world.sent.map((request) => request.kind)).toEqual(['backfill_keys', 'backfill']);
    expect((world.sent[1]?.items as unknown[]).length).toBe(3);
    expect(world.summary.join('\n')).toMatch(/could not check the keys first/);
  });
  it('a dry run prints what would be sent, sends nothing, and needs no secret', async () => {
    const code = await runMode(
      deps({
        ...WIKIMEDIA,
        'INPUT_DRY-RUN': 'true',
        'INPUT_BRIDGE-URL': '',
        'INPUT_BRIDGE-SECRET': '',
      }),
    );
    expect(code).toBe(0);
    expect(world.sent).toHaveLength(0);
    expect(world.log).toContain(
      'notice: Dry run: the keys were not checked against Sore Spot, and nothing was sent.',
    );
    expect(world.summary.join('\n')).toMatch(
      /\| FERN-15 \| 2 \| 2 \| jobs\/payouts.py, jobs\/ledger.py \|/,
    );
  });
  it('without a secret, and not a dry run, it fails and says how to fix it', async () => {
    const code = await runMode(deps({ 'INPUT_BRIDGE-URL': '', 'INPUT_BRIDGE-SECRET': '' }));
    expect(code).toBe(1);
    expect(world.log.join(' ')).toMatch(/dry-run: true/);
  });
  it('refuses a shallow checkout, and says to fetch the whole history', async () => {
    world.shallow = true;
    expect(await runMode(deps({}))).toBe(1);
    expect(world.log.join(' ')).toMatch(/fetch-depth: 0/);
    expect(world.sent).toHaveLength(0);
  });
  it('says plainly when the extra key pattern is no good', async () => {
    expect(await runMode(deps({ 'INPUT_EXTRA-KEY-PATTERN': 'T\\d+' }))).toBe(1);
    expect(world.log.join(' ')).toMatch(/one capture group/);
  });
  it('tries again while Sore Spot cannot be reached, waiting longer each time', async () => {
    world.replies = [new BridgeUnreachable('Sore Spot answered 503.'), new BridgeUnreachable('x')];
    expect(await runMode(deps(WIKIMEDIA))).toBe(0);
    expect(world.sent.map((request) => request.kind)).toEqual([
      'backfill_keys',
      'backfill_keys',
      'backfill_keys',
      'backfill',
    ]);
    expect(world.slept).toEqual([2000, 4000]);
  });
  it('stops, and fails, when Sore Spot refuses or does not accept the pairing', async () => {
    world.replies = [new BridgeRefused('This pairing is for acme/api only.')];
    expect(await runMode(deps(WIKIMEDIA))).toBe(1);
    expect(world.log.join(' ')).toMatch(/acme\/api only. The keys could not be checked/);
    expect(world.sent).toHaveLength(1);
    world.replies = [null, new BridgeRefused('Too many.')];
    world.sent = [];
    expect(await runMode(deps(WIKIMEDIA))).toBe(1);
    expect(world.log.join(' ')).toMatch(/Too many. Stopped at request 1 of 1/);
    world.replies = [new BridgeNotAccepted('Sore Spot did not accept the signature.')];
    world.sent = [];
    expect(await runMode(deps(WIKIMEDIA))).toBe(1);
    expect(world.sent).toHaveLength(1);
  });
  it('gives up after a few tries', async () => {
    const down = deps({}, async () => {
      throw new BridgeUnreachable('Sore Spot could not be reached.');
    });
    await expect(sendWithRetry(down, { kind: 'backfill' })).rejects.toThrow(BridgeUnreachable);
    expect(world.slept).toHaveLength(ATTEMPTS - 1);
  });
  it('signs each request, names its pairing, and says it comes from GitHub', async () => {
    const seen: Array<{ headers: Record<string, string>; body: string }> = [];
    const fetchImpl = (async (
      _url: string,
      init: { headers: Record<string, string>; body: string },
    ) => {
      seen.push(init);
      return new Response(JSON.stringify(replyTo(JSON.parse(init.body))), { status: 200 });
    }) as never;
    const signed = deps(WIKIMEDIA, (request) =>
      callBridge({
        url: 'https://bridge.test/x?pairing=0123456789abcdef',
        secret: 's'.repeat(64),
        request,
        fetchImpl,
      }),
    );
    expect(await runMode(signed)).toBe(0);
    const [sent] = seen;
    expect(sent?.headers['x-sore-spot-pairing']).toBe('0123456789abcdef');
    expect(
      isSignedBridgeBody('s'.repeat(64), {
        timestamp: sent?.headers['x-sore-spot-timestamp'],
        signature: sent?.headers['x-sore-spot-signature'],
        body: sent?.body ?? '',
      }),
    ).toBe(true);
    expect(JSON.parse(sent?.body ?? '{}')).toMatchObject({
      host: 'github',
      kind: 'backfill_keys',
    });
    expect(seen.map((each) => parseBridgeRequest(each.body))).toMatchObject([
      { kind: 'backfill_keys', repository: 'wikimedia/operations-puppet' },
      { kind: 'backfill', repository: 'wikimedia/operations-puppet' },
    ]);
  });
});

describe('preflight batches', () => {
  it('asks about at most 2,000 keys and ids a request, each read by the bridge', () => {
    const items = Array.from({ length: 4500 }, (_, index) =>
      index % 3 === 0
        ? { ref: `T${index + 1}`, commits: 1, paths: ['a.ts'] }
        : { key: `AB-${index + 1}`, commits: 1, paths: ['a.ts'] },
    );
    const requests = preflightBatches('acme/api', items);
    expect(requests.map((request) => request.keys.length + request.refs.length)).toEqual([
      IDS_PER_PREFLIGHT,
      IDS_PER_PREFLIGHT,
      500,
    ]);
    for (const request of requests)
      expect(parseBridgeRequest(JSON.stringify(request))).toEqual(request);
  });
});
