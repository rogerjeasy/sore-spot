/**
 * Which work items a deployment shipped, and which it took back. A key counts only where it
 * names the change: a merged pull request's title or branch, or for a commit with no pull
 * request the start of its subject. A mention further on ("see WMR-6") names nothing. A key
 * named only by reverts is reported rolled back, so a sore spot healed on it opens again.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { readInputs } from '../../github/src/context.mjs';
import { leadingKeys } from '../../github/src/keys.mjs';
import { deployedKeys, eventSources, isRevert } from '../../github/src/deployed.mjs';
import { runMode } from '../../github/src/modes.mjs';

describe('the keys a commit subject names', () => {
  it.each([
    ['WMR-110: raise thread_pool_max (see WMR-6)', ['WMR-110']],
    ['WMR-110 raise thread_pool_max', ['WMR-110']],
    ['[WMR-110] raise thread_pool_max', ['WMR-110']],
    ['[WMR-110][WMR-111] two at once', ['WMR-110', 'WMR-111']],
    ['WMR-110, WMR-111: two at once', ['WMR-110', 'WMR-111']],
    ['Raise thread_pool_max for WMR-110', []],
    ['Fix the UTF-8 reader', []],
    ['', []],
  ])('%s names %j', (subject, keys) => {
    expect(leadingKeys(subject)).toEqual(keys);
  });
});

describe('what reads as a revert', () => {
  it.each([
    'Revert "WMR-6 T216140: fix"',
    'Revert WMR-6',
    'revert: WMR-6 the fix',
    'Back out WMR-6 (#9)',
    'Backout WMR-6',
    'Undo WMR-6',
    'Roll back WMR-6',
    'Revert "Reapply "WMR-6 the fix""',
    'Undo the cache rule\n\nThis reverts commit 0123456789abcdef.',
    'Merge pull request #9 from acme/revert-8-wmr-6-fix',
  ])('%s is a revert', (text) => {
    expect(isRevert(text)).toBe(true);
  });
  it.each([
    'WMR-6 the fix',
    'Reapply "WMR-6 the fix"',
    'Revert "Revert "WMR-6 the fix""',
    'Reverted the flag default WMR-6',
    'Merge pull request #10 from acme/revert-9-revert-8-wmr-6-fix',
  ])('%s is not', (text) => {
    expect(isRevert(text)).toBe(false);
  });
});

describe('the keys an event names, with no pull request found', () => {
  const named = (event: object) => deployedKeys(eventSources(event as never));
  it('a mention further on in the subject is not a deployment of that key', () => {
    const event = { head_commit: { message: 'WMR-110: raise thread_pool_max (see WMR-6)' } };
    expect(named(event)).toEqual({ keys: ['WMR-110'], revertedOnly: [] });
  });
  it('nor is a key in the body', () => {
    const event = { head_commit: { message: 'WMR-110 raise the pool\n\nFollows WMR-6.' } };
    expect(named(event)).toEqual({ keys: ['WMR-110'], revertedOnly: [] });
  });
  it('"Back out WMR-6" takes WMR-6 back', () => {
    expect(named({ head_commit: { message: 'Back out WMR-6 (#9)' } })).toEqual({
      keys: [],
      revertedOnly: ['WMR-6'],
    });
  });
  it('a merge commit names its pull request: its title and branch', () => {
    const event = {
      head_commit: {
        message:
          'Merge pull request #9 from acme/revert-8-wmr-6-fix\n\nRevert "WMR-6 T216140: fix"',
      },
    };
    expect(named(event)).toEqual({ keys: [], revertedOnly: ['WMR-6'] });
    const fix = { head_commit: { message: 'Merge pull request #8 from acme/WMR-6-fix\n\nFix' } };
    expect(named(fix)).toEqual({ keys: ['WMR-6'], revertedOnly: [] });
  });
  it('the newest mention of a key decides', () => {
    const event = { commits: [{ message: 'WMR-6 the fix' }, { message: 'Undo WMR-6' }] };
    expect(named(event)).toEqual({ keys: [], revertedOnly: ['WMR-6'] });
  });
});

const REPLY = {
  kind: 'deployment',
  followUps: 1,
  recorded: 1,
  already: 0,
  refused: 0,
  changed: 1,
  notes: [],
};

const world = {
  sent: [] as Array<Record<string, unknown>>,
  log: [] as string[],
  asked: [] as string[],
  pulls: new Map<string, Array<Record<string, unknown>>>(),
  pullsFail: false,
};

function deps(event: object, env: Record<string, string> = {}) {
  return {
    inputs: readInputs({
      'INPUT_BRIDGE-URL': 'https://bridge.test/x',
      'INPUT_BRIDGE-SECRET': 's'.repeat(64),
      INPUT_MODE: 'deployment',
      ...env,
    }),
    run: {
      repository: 'acme/app',
      sha: 'feed000',
      serverUrl: 'https://github.com',
      workflow: 'Deploy',
      runId: 77,
      runNumber: 7,
    },
    event,
    gh: {
      pullsOfCommit: async (_repository: string, sha: string) => {
        world.asked.push(sha);
        if (world.pullsFail) throw new Error('GitHub refused');
        return world.pulls.get(sha) ?? [];
      },
    },
    bridge: async (request: Record<string, unknown>) => {
      world.sent.push(request);
      return REPLY;
    },
    log: {
      info: (text: string) => world.log.push(text),
      notice: (text: string) => world.log.push(`notice: ${text}`),
      warning: (text: string) => world.log.push(`warning: ${text}`),
      error: (text: string) => world.log.push(`error: ${text}`),
    },
    summary: () => undefined,
  } as never;
}

beforeEach(() => {
  world.sent = [];
  world.log = [];
  world.asked = [];
  world.pulls = new Map();
  world.pullsFail = false;
});

describe('mode deployment: the keys of the merged pull requests', () => {
  it('each pushed commit is looked up: its merged pull request names the keys', async () => {
    world.pulls.set('c1', [
      { title: 'WMR-110 Raise the pool (see WMR-6)', head: { ref: 'wmr-110' }, merged_at: 'x' },
    ]);
    const event = {
      commits: [{ id: 'c1', message: 'Raise the pool, as WMR-6 asked' }],
      head_commit: { id: 'c1', message: 'Raise the pool, as WMR-6 asked' },
    };
    expect(await runMode(deps(event))).toBe(0);
    expect(world.asked).toEqual(['c1']);
    expect(world.sent).toHaveLength(1);
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-110', 'WMR-6'], state: 'successful' });
  });
  it('a pull request not merged names nothing', async () => {
    world.pulls.set('c1', [{ title: 'WMR-7 Draft', head: { ref: 'WMR-7' }, merged_at: null }]);
    await runMode(deps({ head_commit: { id: 'c1', message: 'WMR-110 the pool' } }));
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-110'] });
  });
  it('a commit with no pull request names the keys at the start of its subject only', async () => {
    await runMode(deps({ head_commit: { id: 'c1', message: 'WMR-110: the pool (see WMR-6)' } }));
    expect(world.sent).toHaveLength(1);
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-110'] });
  });
  it('when GitHub cannot say, the commit is read as one with no pull request', async () => {
    world.pullsFail = true;
    await runMode(deps({ head_commit: { id: 'c1', message: 'WMR-110 the pool (see WMR-6)' } }));
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-110'] });
  });
  it('a workflow_run asks for the pull requests of the commit it ran on', async () => {
    world.pulls.set('w1', [{ title: 'FERN-16 Fix payouts', head: { ref: 'f' }, merged_at: 'x' }]);
    const event = { workflow_run: { head_sha: 'w1', display_title: 'Fix payouts' } };
    await runMode(deps(event));
    expect(world.sent[0]).toMatchObject({ keys: ['FERN-16'] });
  });
});

describe('mode deployment: a revert is reported as a rollback', () => {
  it('a key named only by a revert is sent rolled back, with no run to name', async () => {
    const event = {
      head_commit: {
        message:
          'Merge pull request #9 from acme/revert-8-wmr-6-fix\n\nRevert "WMR-6 T216140: fix"',
      },
    };
    expect(await runMode(deps(event))).toBe(0);
    expect(world.sent).toHaveLength(1);
    expect(world.sent[0]).toMatchObject({
      kind: 'deployment',
      keys: ['WMR-6'],
      state: 'rolled_back',
      environment: { name: 'production', type: 'production' },
      pipeline: { runId: 77 },
    });
    expect(world.sent[0]?.rollbackOf).toBeUndefined();
    const log = world.log.join('\n');
    expect(log).toMatch(/1 work item is named only in revert commits: reported as rolled back/);
    expect(log).not.toMatch(/WMR-6/);
  });
  it('a pull request GitHub made to revert one is a revert as well', async () => {
    world.pulls.set('c9', [
      { title: 'Back out WMR-6', head: { ref: 'back-out-wmr-6' }, merged_at: 'x' },
    ]);
    await runMode(deps({ head_commit: { id: 'c9', message: 'Back out WMR-6 (#9)' } }));
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['WMR-6'], state: 'rolled_back' }),
    ]);
  });
  it('deployed keys and reverted keys go in their own requests', async () => {
    const event = { commits: [{ message: 'WMR-7 Tighten the rule' }, { message: 'Undo WMR-6' }] };
    await runMode(deps(event));
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['WMR-7'], state: 'successful' }),
      expect.objectContaining({ keys: ['WMR-6'], state: 'rolled_back' }),
    ]);
  });
  it('a rollback asked for without its run is sent: Sore Spot finds the run', async () => {
    const event = { head_commit: { message: 'WMR-6 the fix' } };
    expect(await runMode(deps(event, { INPUT_STATE: 'rolled_back' }))).toBe(0);
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['WMR-6'], state: 'rolled_back' }),
    ]);
    expect(world.sent[0]?.rollbackOf).toBeUndefined();
  });
});
