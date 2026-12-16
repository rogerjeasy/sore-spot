/**
 * The action's three jobs, run with a GitHub and a Sore Spot that are not real: what it
 * sends, what it writes on the pull request, and when it fails the step.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { BridgeUnreachable, callBridge } from '../../github/src/bridge.mjs';
import { MARKER } from '../../github/src/comment.mjs';
import { readInputs } from '../../github/src/context.mjs';
import { gitHub } from '../../github/src/github.mjs';
import { runMode } from '../../github/src/modes.mjs';
import { isSignedBridgeBody } from '../../src/shared/bridge/signature';

const PULL_REQUEST = {
  number: 12,
  title: 'FERN-22 Faster payouts',
  html_url: 'https://github.com/acme/app/pull/12',
  merged: true,
  head: { ref: 'fern/FERN-22', sha: 'abcdef1234567890' },
};

const world = {
  sent: [] as Array<Record<string, unknown>>,
  reply: undefined as unknown,
  comments: [] as Array<{ id: number; body: string }>,
  written: [] as Array<{ body: string; existing?: { id: number } }>,
  log: [] as string[],
  outputs: {} as Record<string, string>,
  pulls: [] as Array<{ title?: string; head?: { ref?: string } }>,
};

function deps(env: Record<string, string>, event: object) {
  return {
    inputs: readInputs({
      'INPUT_BRIDGE-URL': 'https://bridge.test/x',
      'INPUT_BRIDGE-SECRET': 's'.repeat(64),
      ...env,
    }),
    run: {
      repository: 'acme/app',
      sha: 'abcdef1234567890',
      serverUrl: 'https://github.com',
      workflow: 'Deploy',
      runId: 77,
      runNumber: 7,
    },
    event,
    gh: {
      listFiles: async () => [{ filename: 'jobs/venue_payouts.py', status: 'modified' }],
      findComment: async (_repository: string, _number: number, marker: string) =>
        world.comments.find((comment) => comment.body.startsWith(marker)),
      writeComment: async (
        _repository: string,
        _number: number,
        body: string,
        existing?: { id: number },
      ) => {
        world.written.push({ body, existing });
      },
      pullsOfCommit: async () => world.pulls,
    },
    bridge: async (request: Record<string, unknown>) => {
      world.sent.push(request);
      if (world.reply instanceof Error) throw world.reply;
      return world.reply;
    },
    log: {
      info: (text: string) => world.log.push(text),
      notice: (text: string) => world.log.push(`notice: ${text}`),
      warning: (text: string) => world.log.push(`warning: ${text}`),
      error: (text: string) => world.log.push(`error: ${text}`),
    },
    setOutput: (name: string, value: string) => {
      world.outputs[name] = value;
    },
    summary: () => undefined,
  } as never;
}

const HELD = {
  kind: 'check',
  outcome: 'waiting',
  passes: false,
  summary: 'Sore Spot: this change waits for FERN-12.',
  cards: [{ soreSpotId: 's1', lines: ['FERN-12: Payouts ran twice'], answerable: true }],
  workItemKey: 'FERN-22',
};

beforeEach(() => {
  world.sent = [];
  world.reply = undefined;
  world.comments = [];
  world.written = [];
  world.log = [];
  world.outputs = {};
  world.pulls = [];
});

describe('mode check', () => {
  it('fails the step while the check does not pass, and writes one comment', async () => {
    world.reply = HELD;
    const code = await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(code).toBe(1);
    expect(world.sent[0]).toMatchObject({ kind: 'check', workItemKey: 'FERN-22' });
    expect(world.written).toHaveLength(1);
    expect(world.written[0]?.body.startsWith(MARKER)).toBe(true);
    expect(world.outputs).toEqual({ passes: 'false', outcome: 'waiting' });
    expect(world.log).toContain('error: Sore Spot: this change waits for FERN-12.');
  });
  it('updates its earlier comment rather than writing another', async () => {
    world.reply = { ...HELD, outcome: 'note', passes: true };
    world.comments = [{ id: 5, body: `${MARKER}\nold` }];
    expect(await runMode(deps({}, { pull_request: PULL_REQUEST }))).toBe(0);
    expect(world.written[0]?.existing).toEqual({ id: 5, body: `${MARKER}\nold` });
  });
  it('a clean check passes and writes nothing', async () => {
    world.reply = { ...HELD, outcome: 'nothing', passes: true, cards: [] };
    expect(await runMode(deps({}, { pull_request: PULL_REQUEST }))).toBe(0);
    expect(world.written).toHaveLength(0);
  });
  it('when Sore Spot cannot be reached, the check passes and says so', async () => {
    world.reply = new BridgeUnreachable('Sore Spot answered 503.');
    expect(await runMode(deps({}, { pull_request: PULL_REQUEST }))).toBe(0);
    expect(world.written[0]?.body).toContain('not checked');
    expect(world.outputs.outcome).toBe('not_checked');
  });
  it('with no secrets, as on a pull request from a fork, it sends nothing and passes', async () => {
    const code = await runMode(deps({ 'INPUT_BRIDGE-SECRET': '' }, { pull_request: PULL_REQUEST }));
    expect(code).toBe(0);
    expect(world.sent).toHaveLength(0);
  });
  it('an unknown mode fails the step', async () => {
    expect(await runMode(deps({ INPUT_MODE: 'heal-everything' }, {}))).toBe(1);
  });
});

describe('mode fix-files', () => {
  it('sends a merged pull request’s files with the keys it names', async () => {
    world.reply = { kind: 'fix_files', soreSpots: 1, proposed: 1 };
    const code = await runMode(deps({ INPUT_MODE: 'fix-files' }, { pull_request: PULL_REQUEST }));
    expect(code).toBe(0);
    expect(world.sent[0]).toMatchObject({
      kind: 'fix_files',
      pullRequestId: 12,
      keys: ['FERN-22'],
      paths: ['jobs/venue_payouts.py'],
    });
  });
  it('sends nothing for a pull request closed without merging', async () => {
    const closed = { ...PULL_REQUEST, merged: false };
    expect(await runMode(deps({ INPUT_MODE: 'fix-files' }, { pull_request: closed }))).toBe(0);
    expect(world.sent).toHaveLength(0);
  });
});

describe('mode deployment', () => {
  const PUSH = { head_commit: { message: 'Merge pull request #12 from acme/FERN-15-fix' } };
  const REPLY = {
    kind: 'deployment',
    followUps: 1,
    recorded: 1,
    already: 0,
    refused: 0,
    changed: 1,
    notes: [],
  };
  it('reports the run’s deployment for the keys the pushed commits name', async () => {
    world.reply = REPLY;
    expect(await runMode(deps({ INPUT_MODE: 'deployment' }, PUSH))).toBe(0);
    expect(world.sent[0]).toMatchObject({
      kind: 'deployment',
      keys: ['FERN-15'],
      state: 'successful',
      environment: { name: 'production', type: 'production' },
      pipeline: { provider: 'GitHub Actions', name: 'workflow Deploy', runId: 77, runNumber: 7 },
    });
    expect(world.log[0]).toMatch(
      /1 of 1 follow-up recorded from this run; 0 already recorded, 0 refused. 1 sore spot changed state./,
    );
  });
  it('with no key in the event, asks GitHub which pull requests the commit came from', async () => {
    world.reply = REPLY;
    world.pulls = [{ title: 'Fix payouts', head: { ref: 'FERN-16-fix' } }];
    await runMode(deps({ INPUT_MODE: 'deployment' }, {}));
    expect(world.sent[0]).toMatchObject({ keys: ['FERN-16'] });
  });
  it('a rollback without the run it takes back is a mistake in the workflow', async () => {
    const code = await runMode(
      deps({ INPUT_MODE: 'deployment', INPUT_STATE: 'rolled_back' }, PUSH),
    );
    expect(code).toBe(1);
    expect(world.sent).toHaveLength(0);
  });
  it('never fails the deploy: what Sore Spot refused is a warning', async () => {
    world.reply = new Error('socket hang up');
    expect(await runMode(deps({ INPUT_MODE: 'deployment' }, PUSH))).toBe(0);
    expect(world.log.some((line) => line.startsWith('warning: Sore Spot could not be told'))).toBe(
      true,
    );
  });
});

describe('callBridge', () => {
  const fake = (status: number, body: object) =>
    (async (_url: string, init: { headers: Record<string, string>; body: string }) => {
      world.sent.push({ headers: init.headers, body: init.body });
      return new Response(JSON.stringify(body), { status });
    }) as never;
  it('signs the exact body it sends', async () => {
    const reply = await callBridge({
      url: 'https://bridge.test/x',
      secret: 's'.repeat(64),
      request: { kind: 'ping' },
      fetchImpl: fake(200, { kind: 'ping', ok: true }),
    });
    expect(reply).toEqual({ kind: 'ping', ok: true });
    const sent = world.sent[0] as { headers: Record<string, string>; body: string };
    expect(
      isSignedBridgeBody('s'.repeat(64), {
        timestamp: sent.headers['x-sore-spot-timestamp'],
        signature: sent.headers['x-sore-spot-signature'],
        body: sent.body,
      }),
    ).toBe(true);
  });
  it.each([
    [400, { error: 'The request names no work item.' }, /names no work item/],
    [401, { error: 'Not a signed request.' }, /Pair again in Jira/],
    [500, { error: 'x' }, /answered 500/],
  ])('says what status %s means', async (status, body, message) => {
    await expect(
      callBridge({
        url: 'https://bridge.test/x',
        secret: 's',
        request: {},
        fetchImpl: fake(status, body),
      }),
    ).rejects.toThrow(message);
  });
});

describe('gitHub().findComment', () => {
  it('finds the bot’s own comment by its marker, never a person’s copy of it', async () => {
    const comments = [
      { id: 1, body: `${MARKER} pasted by someone`, user: { type: 'User' } },
      { id: 2, body: `${MARKER}\nthe check`, user: { type: 'Bot' } },
    ];
    const gh = gitHub({
      token: 't',
      fetchImpl: (async () => new Response(JSON.stringify(comments))) as never,
    });
    expect(await gh.findComment('acme/app', 12, MARKER)).toMatchObject({ id: 2 });
  });
});
