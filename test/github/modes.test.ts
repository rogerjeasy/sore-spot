/**
 * The action's three jobs, run with a GitHub and a Sore Spot that are not real: what it
 * sends, what it writes on the pull request, and when it fails the step.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  BridgeNotAccepted,
  BridgeRefused,
  BridgeSlow,
  BridgeUnreachable,
  callBridge,
  NOT_REACHED,
  UP_BUT_NOT_CHECKED,
} from '../../github/src/bridge.mjs';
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
  deleted: [] as number[],
  log: [] as string[],
  outputs: {} as Record<string, string>,
  pulls: [] as Array<{ title?: string; head?: { ref?: string } }>,
  /** Replies for the next checks, in order, before world.reply. */
  queue: [] as unknown[],
  /** The pull request's files, as GitHub lists them; empty: one file. */
  files: [] as Array<{ filename: string; status?: string }>,
  /** A fake clock: sleeping moves it on. */
  clock: 0,
  slept: [] as number[],
  /** The pull request's commit messages, oldest first; an Error: GitHub refused. */
  commitMessages: [] as string[] | Error,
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
      listFiles: async () =>
        world.files.length
          ? world.files
          : [{ filename: 'jobs/venue_payouts.py', status: 'modified' }],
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
      deleteComment: async (_repository: string, id: number) => {
        world.deleted.push(id);
        world.comments = world.comments.filter((comment) => comment.id !== id);
      },
      pullsOfCommit: async () => world.pulls,
      pullCommits: async () => {
        if (world.commitMessages instanceof Error) throw world.commitMessages;
        return world.commitMessages.map((message) => ({ commit: { message } }));
      },
    },
    bridge: async (request: Record<string, unknown>) => {
      world.sent.push(request);
      const reply = world.queue.length ? world.queue.shift() : world.reply;
      if (reply instanceof Error) throw reply;
      return reply;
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
    now: () => world.clock,
    sleep: async (ms: number) => {
      world.slept.push(ms);
      world.clock += ms;
    },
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
  world.deleted = [];
  world.log = [];
  world.outputs = {};
  world.pulls = [];
  world.queue = [];
  world.files = [];
  world.clock = 1_000_000;
  world.slept = [];
  world.commitMessages = ['Faster payouts'];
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
  it('fails closed: when Sore Spot cannot be reached, the check fails and says nothing was checked', async () => {
    world.reply = new BridgeUnreachable(NOT_REACHED, 'TypeError (ECONNREFUSED)');
    expect(await runMode(deps({}, { pull_request: PULL_REQUEST }))).toBe(1);
    expect(world.written[0]?.body).toContain('Nothing was checked in this pull request');
    expect(world.outputs).toEqual({ passes: 'false', outcome: 'not_checked' });
    expect(world.log).toContain(
      'warning: Sore Spot could not be reached. (TypeError (ECONNREFUSED)) Nothing was checked.',
    );
  });
  it('with fail-open, an unreachable Sore Spot passes the check, and says so', async () => {
    world.reply = new BridgeUnreachable(NOT_REACHED);
    const event = { pull_request: PULL_REQUEST };
    expect(await runMode(deps({ 'INPUT_FAIL-OPEN': 'true' }, event))).toBe(0);
    expect(world.written[0]?.body).toContain(
      'the check passes because this workflow sets fail-open',
    );
  });
  it('a request Sore Spot refuses fails the check, even with fail-open', async () => {
    world.reply = new BridgeRefused('The request names no repository.');
    const event = { pull_request: PULL_REQUEST };
    expect(await runMode(deps({ 'INPUT_FAIL-OPEN': 'true' }, event))).toBe(1);
    expect(world.outputs.passes).toBe('false');
  });
  it('with no secrets, as on a pull request from a fork, it sends nothing and fails closed', async () => {
    const event = { pull_request: PULL_REQUEST };
    expect(await runMode(deps({ 'INPUT_BRIDGE-SECRET': '' }, event))).toBe(1);
    expect(world.sent).toHaveLength(0);
    expect(world.outputs.passes).toBe('false');
    world.outputs = {};
    const open = { 'INPUT_BRIDGE-SECRET': '', 'INPUT_FAIL-OPEN': 'true' };
    expect(await runMode(deps(open, event))).toBe(0);
    expect(world.outputs.passes).toBe('true');
  });
  it('a report with no secrets sends nothing and never fails', async () => {
    const code = await runMode(deps({ 'INPUT_BRIDGE-SECRET': '', INPUT_MODE: 'deployment' }, {}));
    expect(code).toBe(0);
  });
  it('every request names the repository as Sore Spot knows it, for a fork or a mirror', async () => {
    world.reply = { ...HELD, passes: true, outcome: 'note' };
    const known = { INPUT_REPOSITORY: 'wikimedia/operations-puppet' };
    await runMode(deps(known, { pull_request: PULL_REQUEST }));
    world.reply = { kind: 'fix_files', soreSpots: 0, proposed: 0 };
    await runMode(deps({ ...known, INPUT_MODE: 'fix-files' }, { pull_request: PULL_REQUEST }));
    world.reply = {
      kind: 'deployment',
      followUps: 0,
      recorded: 0,
      already: 0,
      refused: 0,
      changed: 0,
      notes: [],
    };
    await runMode(deps({ ...known, INPUT_MODE: 'deployment', INPUT_KEYS: 'FERN-15' }, {}));
    expect(world.sent.map((request) => request.repository)).toEqual([
      'wikimedia/operations-puppet',
      'wikimedia/operations-puppet',
      'wikimedia/operations-puppet',
    ]);
  });
  it('without it, the repository is the one the workflow runs in', async () => {
    world.reply = { ...HELD, passes: true, outcome: 'note' };
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.sent[0]?.repository).toBe('acme/app');
  });
  it('an unknown mode fails the step', async () => {
    expect(await runMode(deps({ INPUT_MODE: 'heal-everything' }, {}))).toBe(1);
  });
});

describe('mode check: what fail-open passes', () => {
  const event = { pull_request: PULL_REQUEST };
  const failOpen = { 'INPUT_FAIL-OPEN': 'true' };
  it('a refusal, a pairing not accepted, or an unreadable reply fails, even with fail-open', async () => {
    for (const refusal of [
      new BridgeRefused('Sore Spot refused this (404).'),
      new BridgeNotAccepted('Sore Spot did not accept the signature.'),
      new BridgeRefused('Sore Spot answered with something that is not JSON.'),
    ]) {
      world.sent = [];
      world.reply = refusal;
      expect(await runMode(deps(failOpen, event))).toBe(1);
      expect(world.sent.some((request) => request.kind === 'ping')).toBe(false);
    }
  });
  it('a 5xx or a timeout, and a ping is answered: Sore Spot is up, so the check fails', async () => {
    world.queue = [new BridgeSlow('Sore Spot answered 502.'), { kind: 'ping', ok: true }];
    expect(await runMode(deps(failOpen, event))).toBe(1);
    expect(world.sent.map((request) => request.kind)).toEqual(['check', 'ping']);
    expect(world.outputs).toEqual({ passes: 'false', outcome: 'not_checked' });
    expect(world.written[0]?.body).toContain(UP_BUT_NOT_CHECKED);
    expect(world.written[0]?.body).toContain('so the check does not pass');
  });
  it('a timeout, and the ping is refused: it answered, so the check fails', async () => {
    world.queue = [new BridgeSlow('Sore Spot did not answer in time.'), new BridgeRefused('no')];
    expect(await runMode(deps(failOpen, event))).toBe(1);
  });
  it('a 5xx, and the ping gets no answer: Sore Spot is down, and fail-open passes it', async () => {
    world.queue = [new BridgeSlow('Sore Spot answered 503.'), new BridgeUnreachable(NOT_REACHED)];
    expect(await runMode(deps(failOpen, event))).toBe(0);
    expect(world.written[0]?.body).toContain('Sore Spot answered 503.');
    expect(world.written[0]?.body).toContain('this workflow sets fail-open');
  });
  it('without fail-open, a 5xx fails whatever the ping says', async () => {
    world.queue = [new BridgeSlow('Sore Spot answered 503.'), new BridgeUnreachable(NOT_REACHED)];
    expect(await runMode(deps({}, event))).toBe(1);
  });
});

describe('mode check: which pull request, and whether an agent made it', () => {
  const PASSING = { ...HELD, outcome: 'nothing', passes: true, cards: [] };
  it('sends the pull request’s number and head commit, so an answer is bound to it', async () => {
    world.reply = PASSING;
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.sent[0]).toMatchObject({ pullRequest: 12, headSha: 'abcdef1234567890' });
    expect(world.sent[0]?.byAgent).toBeUndefined();
  });
  for (const trailer of [
    'Co-Authored-By: Claude <noreply@anthropic.com>',
    'Co-authored-by: Copilot <198982749+Copilot@users.noreply.github.com>',
    'Co-authored-by: Cursor Agent <cursoragent@cursor.com>',
    'Co-authored-by: devin-ai-integration[bot] <158243242+devin-ai-integration[bot]@users.noreply.github.com>',
    'Co-authored-by: Codex <codex@openai.com>',
  ]) {
    it(`a head commit with "${trailer.slice(0, 40)}…" is an agent’s`, async () => {
      world.reply = PASSING;
      world.commitMessages = [`Faster payouts\n\n${trailer}`];
      await runMode(deps({}, { pull_request: PULL_REQUEST }));
      expect(world.sent[0]).toMatchObject({ byAgent: true });
    });
  }
  it('a person as co-author, or a name only mentioned in the message, is not an agent', async () => {
    world.reply = PASSING;
    world.commitMessages = [
      'Ask Claude later about the Cursor position\n\nCo-authored-by: Ada Lovelace <ada@example.com>',
    ];
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.sent[0]?.byAgent).toBeUndefined();
  });
  it('the label "agent" makes it an agent’s, whatever the commit says', async () => {
    world.reply = PASSING;
    await runMode(
      deps({}, { pull_request: { ...PULL_REQUEST, labels: [{ name: 'bug' }, { name: 'Agent' }] } }),
    );
    expect(world.sent[0]).toMatchObject({ byAgent: true });
  });
  it('an agent named on any commit of the pull request, not only the head, makes it an agent’s', async () => {
    world.reply = PASSING;
    world.commitMessages = [
      'Scaffold\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
      'Tidy by hand',
    ];
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.sent[0]).toMatchObject({ byAgent: true });
  });
  it('commits GitHub will not give fail closed: whether an agent made it is unknown', async () => {
    world.reply = PASSING;
    world.commitMessages = new Error('GitHub answered 403');
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.sent[0]).toMatchObject({ byAgent: 'unknown' });
    expect(world.log.some((line) => line.startsWith('warning:'))).toBe(true);
  });
  it('more commits than GitHub lists: unknown, since an unread commit may name an agent', async () => {
    world.reply = PASSING;
    await runMode(deps({}, { pull_request: { ...PULL_REQUEST, commits: 400 } }));
    expect(world.sent[0]).toMatchObject({ byAgent: 'unknown' });
  });
  it('each request says how many the check was sent in, so one batch never clears the rest', async () => {
    world.reply = PASSING;
    world.files = Array.from({ length: 600 }, (_, index) => ({ filename: `f${index}.py` }));
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.sent.map((request) => request.batches)).toEqual([2, 2]);
  });
});

describe('mode check: a card that narrows takes its details out of the edit history', () => {
  const FULL = {
    soreSpotId: 's1',
    lines: [
      'Sore spot: FERN-12, 3 March 2026. Payouts ran twice',
      'What happened: the payout job ran twice after a retry.',
    ],
    answerable: true,
  };
  const RESTRICTED = {
    soreSpotId: 's1',
    lines: ['A restricted incident left an open sore spot on this code.', 'Ask: Payments team.'],
    answerable: true,
  };
  const run = async (card: object) => {
    world.reply = { ...HELD, cards: [card] };
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    const last = world.written.at(-1);
    // GitHub keeps what was written: the next run finds it.
    if (last && !last.existing)
      world.comments = [{ id: world.written.length + 10, body: last.body }];
    else if (last?.existing) world.comments = [{ id: last.existing.id, body: last.body }];
  };
  it('full, then restricted: the old comment is deleted and a new one written', async () => {
    await run(FULL);
    const first = world.comments[0]!.id;
    await run(RESTRICTED);
    expect(world.deleted).toEqual([first]);
    expect(world.written.at(-1)?.existing).toBeUndefined();
    expect(world.written.at(-1)?.body).not.toContain('Payouts ran twice');
  });
  it('full, then full again: the comment is edited, as before', async () => {
    await run(FULL);
    await run({ ...FULL, answerable: false });
    expect(world.deleted).toEqual([]);
    expect(world.written.at(-1)?.existing).toBeDefined();
  });
  it('restricted, then full: edited, nothing is taken back', async () => {
    await run(RESTRICTED);
    await run(FULL);
    expect(world.deleted).toEqual([]);
    expect(world.written.at(-1)?.existing).toBeDefined();
  });
  it('full, then not checked at all: the details go too', async () => {
    await run(FULL);
    world.reply = new BridgeUnreachable(NOT_REACHED);
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.deleted).toHaveLength(1);
  });
  it('a comment from before this rule, with cards, is replaced once', async () => {
    world.comments = [
      { id: 3, body: `${MARKER}\n\n<details><summary>Sore spot: FERN-12</summary>` },
    ];
    world.reply = { ...HELD, cards: [RESTRICTED] };
    await runMode(deps({}, { pull_request: PULL_REQUEST }));
    expect(world.deleted).toEqual([3]);
  });
  it('the comment names no sore spot id: only a short hash of the ones shown in full', async () => {
    await run(FULL);
    expect(world.written[0]?.body).not.toContain('s1');
    expect(world.written[0]?.body).toMatch(/<!-- sore-spot-full: [0-9a-f]{12} -->/);
  });
});

describe('mode check: a large pull request', () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ filename: `f${index}.ts`, status: 'modified' }));
  it('is checked whole, 500 paths a request: a sore spot at path 600 holds the merge', async () => {
    world.files = many(1200);
    world.queue = [
      { ...HELD, outcome: 'nothing', passes: true, summary: 'Sore Spot: nothing here.', cards: [] },
      { ...HELD, outcome: 'answer_needed', summary: 'touches 1 sore spot' },
      { ...HELD, outcome: 'nothing', passes: true, summary: 'Sore Spot: nothing here.', cards: [] },
    ];
    expect(await runMode(deps({}, { pull_request: PULL_REQUEST }))).toBe(1);
    expect(world.sent.map((request) => (request.paths as string[]).length)).toEqual([
      500, 500, 200,
    ]);
    expect(world.outputs).toEqual({ passes: 'false', outcome: 'answer_needed' });
    expect(world.written[0]?.body).toContain('Checked 1200 files');
  });
  it('with fail-open, a later batch out of reach never passes a change an earlier batch held', async () => {
    world.files = many(1200);
    world.queue = [
      { ...HELD, outcome: 'answer_needed', summary: 'touches 1 sore spot' },
      new BridgeUnreachable(NOT_REACHED),
    ];
    expect(await runMode(deps({ 'INPUT_FAIL-OPEN': 'true' }, { pull_request: PULL_REQUEST }))).toBe(
      1,
    );
    expect(world.sent).toHaveLength(2);
    expect(world.outputs).toEqual({ passes: 'false', outcome: 'answer_needed' });
  });
  it('with fail-open, a later batch out of reach after batches that passed: passes, and says so', async () => {
    world.files = many(1200);
    world.queue = [
      { ...HELD, outcome: 'nothing', passes: true, summary: 'Sore Spot: nothing here.', cards: [] },
      new BridgeUnreachable(NOT_REACHED),
    ];
    expect(await runMode(deps({ 'INPUT_FAIL-OPEN': 'true' }, { pull_request: PULL_REQUEST }))).toBe(
      0,
    );
    expect(world.outputs).toEqual({ passes: 'true', outcome: 'not_checked' });
  });
  it('more files than GitHub lists: nothing is sent, and the check fails, saying why', async () => {
    world.files = many(3000);
    const pullRequest = { ...PULL_REQUEST, changed_files: 3412 };
    expect(await runMode(deps({ 'INPUT_FAIL-OPEN': 'true' }, { pull_request: pullRequest }))).toBe(
      1,
    );
    expect(world.sent).toHaveLength(0);
    expect(world.outputs).toEqual({ passes: 'false', outcome: 'not_checked' });
    expect(world.written[0]?.body).toContain(
      'This pull request changes 3,412 files, more than the 3,000 GitHub lists, so Sore Spot cannot see them all.',
    );
    expect(world.written[0]?.body).toContain('so the check does not pass');
    expect(world.written[0]?.body).toContain('Listed 3000 files of acme/app');
  });
  it('3,000 files listed and no count in the event: taken as cut, and not passed', async () => {
    world.files = many(3000);
    expect(await runMode(deps({}, { pull_request: PULL_REQUEST }))).toBe(1);
    expect(world.sent).toHaveLength(0);
    expect(world.log.at(-1)).toContain('changes more than 3,000 files');
  });
  it('exactly as many files as the event says: checked', async () => {
    world.files = many(3000);
    world.reply = { ...HELD, outcome: 'nothing', passes: true, cards: [] };
    const pullRequest = { ...PULL_REQUEST, changed_files: 3000 };
    expect(await runMode(deps({}, { pull_request: pullRequest }))).toBe(0);
    expect(world.sent).toHaveLength(6);
  });
});

describe('mode check: waiting for a person to confirm', () => {
  const answer = { kind: 'not_affected', line: 'Comments only', unconfirmed: true };
  const AWAITING = {
    ...HELD,
    outcome: 'answer_needed',
    summary: 'Sore Spot: waiting for a person to confirm the answer in Jira, on FERN-22.',
    cards: [{ ...HELD.cards[0], answer }],
  };
  const CONFIRMED = {
    ...AWAITING,
    outcome: 'note',
    passes: true,
    summary: 'Sore Spot: go ahead. Nothing more is asked of this change.',
    cards: [
      {
        ...HELD.cards[0],
        answer: { ...answer, unconfirmed: false, confirmedOn: '17 December 2026, 02:00 UTC' },
      },
    ],
  };
  const event = { pull_request: PULL_REQUEST };
  const waits = (minutes: string) => ({ 'INPUT_WAIT-FOR-CONFIRMATION': minutes });

  it('by default it does not wait: one check, and the job says to re-run it', async () => {
    world.reply = AWAITING;
    expect(await runMode(deps({}, event))).toBe(1);
    expect(world.sent).toHaveLength(1);
    expect(world.slept).toEqual([]);
    expect(world.written[0]?.body).toContain('Then re-run this job');
  });
  it('asks again every 30 seconds, and passes by itself once a person confirms', async () => {
    world.queue = [AWAITING, AWAITING, AWAITING];
    world.reply = CONFIRMED;
    expect(await runMode(deps(waits('5'), event))).toBe(0);
    expect(world.sent).toHaveLength(4);
    expect(world.sent.every((request) => request.kind === 'check')).toBe(true);
    expect(world.slept).toEqual([30_000, 30_000, 30_000]);
    expect(world.outputs).toEqual({ passes: 'true', outcome: 'note' });
    // The comment says the check waits, then that it passes.
    expect(world.written[0]?.body).toContain(
      'This check waits up to 5 minutes for the confirmation',
    );
    expect(world.written.at(-1)?.body).toContain('### Sore Spot: passes');
    expect(world.log).toContain('Sore Spot: not confirmed yet; 4 min 0 s left.');
    expect(world.log).toContain('Sore Spot: confirmed in Jira. The check passes.');
  });
  it('one plain line a time it asks, and when time runs out it fails and says to re-run', async () => {
    world.reply = AWAITING;
    expect(await runMode(deps(waits('2'), event))).toBe(1);
    expect(world.sent).toHaveLength(5);
    expect(
      world.log.filter((line) => line.startsWith('Sore Spot: not confirmed yet')),
    ).toHaveLength(4);
    expect(world.log).toContain('Sore Spot: no person confirmed within 2 min.');
    expect(world.written.at(-1)?.body).toContain(
      'This check waited 2 minutes and no person confirmed. Once one does, re-run this job',
    );
    expect(world.outputs.passes).toBe('false');
  });
  it('never waits more than 30 minutes: at most 60 more checks', async () => {
    world.reply = AWAITING;
    expect(await runMode(deps(waits('600'), event))).toBe(1);
    expect(world.sent).toHaveLength(61);
    expect(world.clock - 1_000_000).toBe(30 * 60_000);
  });
  it('does not wait for an answer that is still needed, nor when nothing is asked', async () => {
    world.reply = { ...HELD, outcome: 'answer_needed' };
    expect(await runMode(deps(waits('5'), event))).toBe(1);
    world.reply = { ...HELD, outcome: 'note', passes: true };
    expect(await runMode(deps(waits('5'), event))).toBe(0);
    expect(world.sent).toHaveLength(2);
    expect(world.slept).toEqual([]);
  });
  it('a Sore Spot that cannot be heard once is asked again; one that refuses ends the wait', async () => {
    world.queue = [AWAITING, new BridgeUnreachable(NOT_REACHED), CONFIRMED];
    expect(await runMode(deps(waits('5'), event))).toBe(0);
    expect(world.log).toContain(
      'Sore Spot could not be reached this time; it is asked again in a moment.',
    );
    world.queue = [AWAITING, new BridgeRefused('No.')];
    world.sent = [];
    world.reply = AWAITING;
    expect(await runMode(deps(waits('5'), event))).toBe(1);
    expect(world.sent).toHaveLength(2);
    expect(world.written.at(-1)?.body).toContain('Then re-run this job');
  });
  it('the result changing in Jira ends the wait with the new result', async () => {
    world.queue = [AWAITING, { ...HELD, outcome: 'answer_needed' }];
    world.reply = CONFIRMED;
    expect(await runMode(deps(waits('5'), event))).toBe(1);
    expect(world.sent).toHaveLength(2);
    expect(world.written.at(-1)?.body).toContain('### Sore Spot: answer needed');
  });
  it('reads the input as whole minutes from 0 to 30', () => {
    const read = (text: string) =>
      readInputs({ 'INPUT_WAIT-FOR-CONFIRMATION': text }).waitForConfirmation;
    expect([
      read(''),
      read('0'),
      read('-3'),
      read('2.5'),
      read('x'),
      read('7'),
      read('31'),
    ]).toEqual([0, 0, 0, 0, 0, 7, 30]);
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
  it('a rollback without the run it takes back is sent: Sore Spot finds the run', async () => {
    world.reply = REPLY;
    const code = await runMode(
      deps({ INPUT_MODE: 'deployment', INPUT_STATE: 'rolled_back' }, PUSH),
    );
    expect(code).toBe(0);
    expect(world.sent[0]).toMatchObject({ keys: ['FERN-15'], state: 'rolled_back' });
    expect(world.sent[0]?.rollbackOf).toBeUndefined();
  });
  it('a state that is neither is a mistake in the workflow', async () => {
    const code = await runMode(deps({ INPUT_MODE: 'deployment', INPUT_STATE: 'deployed' }, PUSH));
    expect(code).toBe(1);
    expect(world.sent).toHaveLength(0);
  });
  it('a revert of the follow-up’s fix is reported as its rollback, never as its deployment', async () => {
    world.reply = REPLY;
    const revert = {
      head_commit: {
        message:
          'Revert "WMR-6 T216140: a Varnish instance refuses an empty trusted-network list"\n\nThis reverts commit 0123456789abcdef.',
      },
    };
    expect(await runMode(deps({ INPUT_MODE: 'deployment' }, revert))).toBe(0);
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['WMR-6'], state: 'rolled_back' }),
    ]);
    expect(world.log.join('\n')).toMatch(
      /1 work item is named only in revert commits: reported as rolled back/,
    );
    expect(world.log.join('\n')).not.toMatch(/WMR-6/);
  });
  it('a revert found by its body alone counts as a revert too', async () => {
    world.reply = REPLY;
    const event = {
      commits: [
        { message: 'Undo WMR-6\n\nThis reverts commit 0123456789abcdef0123.' },
        { message: 'WMR-7 Tighten the cache rule' },
      ],
    };
    await runMode(deps({ INPUT_MODE: 'deployment' }, event));
    expect(world.sent).toHaveLength(2);
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-7'], state: 'successful' });
    expect(world.sent[1]).toMatchObject({ keys: ['WMR-6'], state: 'rolled_back' });
  });
  it('a key also named by a commit that is not a revert is reported', async () => {
    world.reply = REPLY;
    const event = {
      commits: [
        { message: 'Revert "WMR-6 first try"' },
        { message: 'WMR-6 The fix, done again properly' },
      ],
    };
    await runMode(deps({ INPUT_MODE: 'deployment' }, event));
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-6'] });
  });
  it('a revert of a revert puts the fix back, and is reported', async () => {
    world.reply = REPLY;
    for (const message of ['Revert "Revert "WMR-6 the fix""', 'Reapply "WMR-6 the fix"']) {
      world.sent = [];
      await runMode(deps({ INPUT_MODE: 'deployment' }, { head_commit: { message } }));
      expect(world.sent[0]).toMatchObject({ keys: ['WMR-6'] });
    }
  });
  it('a pull request GitHub made to revert one is a revert as well', async () => {
    world.reply = REPLY;
    world.pulls = [
      { title: 'Revert "FERN-16 Fix payouts"', head: { ref: 'revert-12-FERN-16-fix' } },
    ];
    await runMode(deps({ INPUT_MODE: 'deployment' }, {}));
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['FERN-16'], state: 'rolled_back' }),
    ]);
  });
  it('a rollback report keeps the keys its revert names', async () => {
    world.reply = REPLY;
    const revert = {
      head_commit: { message: 'Revert "WMR-6 the fix"\n\nThis reverts commit 0123456789abcdef.' },
    };
    const env = {
      INPUT_MODE: 'deployment',
      INPUT_STATE: 'rolled_back',
      'INPUT_ROLLBACK-OF-RUN': '41',
    };
    expect(await runMode(deps(env, revert))).toBe(0);
    expect(world.sent[0]).toMatchObject({
      kind: 'deployment',
      keys: ['WMR-6'],
      state: 'rolled_back',
    });
    expect(world.log.join('\n')).not.toMatch(/named only in revert commits/);
  });
  it('a rollback report with no key in the event still asks GitHub for the pull requests', async () => {
    world.reply = REPLY;
    world.pulls = [
      { title: 'Revert "FERN-16 Fix payouts"', head: { ref: 'revert-12-FERN-16-fix' } },
    ];
    const env = {
      INPUT_MODE: 'deployment',
      INPUT_STATE: 'rolled_back',
      'INPUT_ROLLBACK-OF-RUN': '41',
    };
    await runMode(deps(env, {}));
    expect(world.sent[0]).toMatchObject({ keys: ['FERN-16'], state: 'rolled_back' });
  });
  it('a revert pull request merged with a merge commit is a revert', async () => {
    world.reply = REPLY;
    const merged = {
      head_commit: {
        message:
          'Merge pull request #13 from acme/revert-12-WMR-6-fix\n\nRevert "WMR-6 T216140: refuse an empty list"',
      },
    };
    await runMode(deps({ INPUT_MODE: 'deployment' }, merged));
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['WMR-6'], state: 'rolled_back' }),
    ]);
    world.sent = [];
    const byBranch = {
      head_commit: { message: 'Merge pull request #13 from acme/revert-12-WMR-6-fix' },
    };
    await runMode(deps({ INPUT_MODE: 'deployment' }, byBranch));
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['WMR-6'], state: 'rolled_back' }),
    ]);
    world.sent = [];
    const reapplied = {
      head_commit: {
        message:
          'Merge pull request #14 from acme/revert-13-revert-12-WMR-6-fix\n\nRevert "Revert "WMR-6 T216140: refuse an empty list""',
      },
    };
    await runMode(deps({ INPUT_MODE: 'deployment' }, reapplied));
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-6'] });
  });
  it('the last mention of a key decides: named, then reverted, is not deployed', async () => {
    world.reply = REPLY;
    const event = {
      commits: [{ message: 'WMR-6 the fix' }, { message: 'Revert "WMR-6 the fix"' }],
      head_commit: { message: 'Revert "WMR-6 the fix"' },
    };
    await runMode(deps({ INPUT_MODE: 'deployment' }, event));
    expect(world.sent).toEqual([
      expect.objectContaining({ keys: ['WMR-6'], state: 'rolled_back' }),
    ]);
  });
  it('the last mention of a key decides: reverted, then reapplied, is deployed', async () => {
    world.reply = REPLY;
    const event = {
      commits: [{ message: 'Revert "WMR-6 the fix"' }, { message: 'Reapply "WMR-6 the fix"' }],
      head_commit: { message: 'Reapply "WMR-6 the fix"' },
    };
    await runMode(deps({ INPUT_MODE: 'deployment' }, event));
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-6'] });
  });
  it('the keys input is taken as it is', async () => {
    world.reply = REPLY;
    const revert = { head_commit: { message: 'Revert "WMR-6 the fix"' } };
    await runMode(deps({ INPUT_MODE: 'deployment', INPUT_KEYS: 'WMR-6' }, revert));
    expect(world.sent[0]).toMatchObject({ keys: ['WMR-6'] });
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
  it('names the repository’s own pairing when its address does, and none otherwise', async () => {
    const send = (url: string) =>
      callBridge({
        url,
        secret: 's'.repeat(64),
        request: { kind: 'ping' },
        fetchImpl: fake(200, { kind: 'ping', ok: true }),
      });
    await send('https://bridge.test/x?pairing=0123456789abcdef');
    await send('https://bridge.test/x');
    const [scoped, shared] = world.sent as Array<{ headers: Record<string, string> }>;
    expect(scoped?.headers['x-sore-spot-pairing']).toBe('0123456789abcdef');
    expect(shared?.headers).not.toHaveProperty('x-sore-spot-pairing');
  });
  it.each([
    [400, { error: 'The request names no work item.' }, /names no work item/],
    [401, { error: 'Not a signed request.' }, /Pair again in Jira/],
    [500, { error: 'x' }, /answered 500/],
    [404, { error: 'x' }, /refused this \(404\)/],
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

describe('callBridge: only a failure before connecting is "could not be reached"', () => {
  const answering = (status: number, body = '{}') =>
    (async () => new Response(body, { status })) as never;
  const throwing = (error: unknown) =>
    (async () => {
      throw error;
    }) as never;
  const call = (fetchImpl: never) =>
    callBridge({ url: 'https://bridge.test/x', secret: 's', request: {}, fetchImpl }).catch(
      (caught: unknown) => caught,
    );
  it.each([401, 404, 405, 409, 413, 429])(
    '%s is a refusal, never "unreachable"',
    async (status) => {
      const error = await call(answering(status));
      expect(error).toBeInstanceOf(BridgeRefused);
      expect(error).not.toBeInstanceOf(BridgeUnreachable);
    },
  );
  it('a reply that cannot be read is a refusal', async () => {
    const error = await call(answering(200, '<html>'));
    expect(error).toBeInstanceOf(BridgeRefused);
    expect(error).not.toBeInstanceOf(BridgeUnreachable);
  });
  it.each([500, 502, 503])(
    '%s means Sore Spot was reached: slow, never plainly unreachable',
    async (status) => {
      expect(await call(answering(status))).toBeInstanceOf(BridgeSlow);
    },
  );
  it('a timeout is slow', async () => {
    const timeout = Object.assign(new Error('The operation was aborted due to timeout'), {
      name: 'TimeoutError',
    });
    expect(await call(throwing(timeout))).toBeInstanceOf(BridgeSlow);
  });
  it('a reset after connecting is slow', async () => {
    const reset = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } });
    expect(await call(throwing(reset))).toBeInstanceOf(BridgeSlow);
  });
  it.each([
    'ECONNREFUSED',
    'ENOTFOUND',
    'EAI_AGAIN',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'UND_ERR_CONNECT_TIMEOUT',
  ])('%s, before any connection, is unreachable and not slow', async (code) => {
    const failed = Object.assign(new TypeError('fetch failed'), { cause: { code } });
    const error = await call(throwing(failed));
    expect(error).toBeInstanceOf(BridgeUnreachable);
    expect(error).not.toBeInstanceOf(BridgeSlow);
  });
});

describe('gitHub().findComment: only the action’s own comment', () => {
  const COMMENTS = [
    { id: 1, body: `${MARKER} pasted by someone`, user: { login: 'mallory', type: 'User' } },
    { id: 2, body: `${MARKER} from another app`, user: { login: 'other[bot]', type: 'Bot' } },
    { id: 3, body: `${MARKER}\nthe check`, user: { login: 'github-actions[bot]', type: 'Bot' } },
    { id: 4, body: `${MARKER}\nby a person's token`, user: { login: 'ada', type: 'User' } },
  ];
  const site = (user: { status: number; body?: object }) =>
    (async (url: string) =>
      url.endsWith('/user')
        ? new Response(JSON.stringify(user.body ?? { message: 'no' }), { status: user.status })
        : new Response(JSON.stringify(COMMENTS))) as never;
  it('with the workflow’s token, which cannot say who it is: github-actions[bot]', async () => {
    const gh = gitHub({ token: 't', fetchImpl: site({ status: 403 }) });
    expect(await gh.findComment('acme/app', 12, MARKER)).toMatchObject({ id: 3 });
  });
  it('with a person’s token: that person’s own comment', async () => {
    const gh = gitHub({ token: 't', fetchImpl: site({ status: 200, body: { login: 'ada' } }) });
    expect(await gh.findComment('acme/app', 12, MARKER)).toMatchObject({ id: 4 });
  });
  it('never a comment someone else wrote with the marker', async () => {
    const gh = gitHub({ token: 't', fetchImpl: site({ status: 200, body: { login: 'nobody' } }) });
    expect(await gh.findComment('acme/app', 12, MARKER)).toBeUndefined();
  });
});

describe('callBridge never says the bridge’s address', () => {
  it('a network failure is fixed words; the detail is a name and a code only', async () => {
    const failing = (async () => {
      throw Object.assign(new TypeError('fetch failed for https://secret.example/x'), {
        cause: { code: 'ECONNREFUSED' },
      });
    }) as never;
    const error = await callBridge({
      url: 'https://secret.example/x',
      secret: 's',
      request: {},
      fetchImpl: failing,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BridgeUnreachable);
    const { message, detail } = error as BridgeUnreachable;
    expect(message).toBe('Sore Spot could not be reached.');
    expect(detail).toBe('TypeError (ECONNREFUSED)');
  });
  it('a reply that is not JSON is said in fixed words', async () => {
    await expect(
      callBridge({
        url: 'https://secret.example/x',
        secret: 's',
        request: {},
        fetchImpl: (async () => new Response('<html>https://secret.example</html>')) as never,
      }),
    ).rejects.toThrow(/^Sore Spot answered with something that is not JSON\.$/);
  });
});
