/**
 * The Bitbucket merge check fails open only when no connection to Sore Spot could be made at
 * all. A 5xx or no answer in time means Sore Spot was reached and failed: the merge is held,
 * whatever a ping says. A refusal (a 4xx, or a reply it cannot read) holds the merge, as does a
 * pull request Bitbucket would not give. It names the pull request, the commit it
 * checks, how many batches it sent, and whether an agent made the change.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sent: [] as Array<Record<string, unknown>>,
  reply: undefined as unknown,
  fail: undefined as unknown,
  /** Fails only the request at this index, from 0. */
  failAt: undefined as number | undefined,
  replies: [] as unknown[],
  pingFails: false as false | 'not connected' | 'slow',
  pinged: 0,
  readFails: false,
  paths: ['a.pp'] as string[],
  byAgent: undefined as true | 'unknown' | undefined,
  headSha: 'feedc0ffee12' as string | undefined,
}));

vi.mock('../../bitbucket/src/backend/bridgeClient', async () => {
  const { PlainError } = await import('../../bitbucket/src/shared/api');
  class BridgeUnreachable extends Error {}
  class BridgeSlow extends BridgeUnreachable {}
  class BridgeNotConnected extends BridgeUnreachable {}
  return {
    BridgeUnreachable,
    BridgeSlow,
    BridgeNotConnected,
    BridgeRefused: class BridgeRefused extends PlainError {},
    callBridge: async (_pairing: unknown, request: Record<string, unknown>) => {
      if (request.kind === 'ping') {
        state.pinged += 1;
        if (state.pingFails === 'slow') throw new BridgeSlow('Sore Spot answered 503.');
        if (state.pingFails) throw new BridgeNotConnected('down');
        return { kind: 'ping', ok: true };
      }
      state.sent.push(request);
      if (state.fail && (state.failAt === undefined || state.failAt === state.sent.length - 1))
        throw state.fail;
      return state.replies.shift() ?? state.reply;
    },
  };
});
vi.mock('../../bitbucket/src/backend/pairing', () => ({
  readPairing: async () => ({ url: 'https://x.test/?pairing=0123456789abcdef', secret: 's' }),
}));
vi.mock('../../bitbucket/src/backend/pullRequest', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readChange: async (ref: { pullRequestId: number; headSha?: string }) => {
    if (state.readFails) throw new Error('Bitbucket answered 503.');
    return {
      repository: 'acme/app',
      pullRequestId: ref.pullRequestId,
      headSha: ref.headSha ?? state.headSha,
      ...(state.byAgent ? { byAgent: state.byAgent } : {}),
      paths: state.paths,
      renames: [],
      workItemKey: 'WMR-110',
      title: 'WMR-110',
      workItemKeys: ['WMR-110'],
      keptPaths: state.paths,
      cut: false,
      authorAccountId: '5b10',
    };
  },
}));

const client = await import('../../bitbucket/src/backend/bridgeClient');
const { mergeCheck, refOf } = await import('../../bitbucket/src/backend/mergeCheck');
const { WORDS } = await import('../../bitbucket/src/shared/words');

const passing = {
  kind: 'check',
  outcome: 'note',
  passes: true,
  summary: 'Sore Spot: go ahead.',
  cards: [],
};
const event = (hash?: string) => ({
  pullrequest: { id: 7, ...(hash ? { source: { commit: { hash } } } : {}) },
  repository: { uuid: '{r}' },
  workspace: { uuid: '{w}' },
});

beforeEach(() => {
  state.sent = [];
  state.reply = passing;
  state.fail = undefined;
  state.failAt = undefined;
  state.replies = [];
  state.pingFails = false;
  state.pinged = 0;
  state.readFails = false;
  state.paths = ['a.pp'];
  state.byAgent = undefined;
  state.headSha = 'feedc0ffee12';
});

describe('what the merge check sends', () => {
  it('names the pull request, its head commit and which batch of how many, on every batch', async () => {
    state.paths = Array.from({ length: 501 }, (_, index) => `f${index}.pp`);
    state.byAgent = true;
    await mergeCheck(event());
    expect(state.sent).toHaveLength(2);
    state.sent.forEach((request, index) =>
      expect(request).toMatchObject({
        kind: 'check',
        repository: 'acme/app',
        pullRequest: 7,
        headSha: 'feedc0ffee12',
        byAgent: true,
        batch: index + 1,
        batches: 2,
      }),
    );
  });
  it('takes the whole head commit from the merge check event, never a cut one', () => {
    expect(refOf(event('ABCDEF0123456789abcdef0123456789abcdef01')).headSha).toBe(
      'abcdef0123456789abcdef0123456789abcdef01',
    );
    expect(refOf(event()).headSha).toBeUndefined();
  });
  it('a change by a person sends no agent flag; one whose commits could not be read sends "unknown"', async () => {
    await mergeCheck(event());
    expect(state.sent[0]?.byAgent).toBeUndefined();
    state.sent = [];
    state.byAgent = 'unknown';
    await mergeCheck(event());
    expect(state.sent[0]?.byAgent).toBe('unknown');
  });
});

describe('when the check cannot be made', () => {
  it('Sore Spot could not be connected to: the merge passes and says so', async () => {
    state.fail = new client.BridgeNotConnected('fetch failed');
    expect(await mergeCheck(event())).toEqual({ success: true, message: WORDS.couldNotCheck });
    expect(state.pinged).toBe(0);
  });
  it('too slow or a 5xx, and a ping shows Sore Spot is up: the merge is held', async () => {
    state.fail = new client.BridgeSlow('Sore Spot took too long.');
    expect(await mergeCheck(event())).toEqual({ success: false, message: WORDS.slowButUp });
    expect(state.pinged).toBe(1);
  });
  it('a 5xx, and the ping is not answered: Sore Spot is failing, and the merge is still held', async () => {
    state.fail = new client.BridgeSlow('Sore Spot answered 503.');
    state.pingFails = 'not connected';
    expect(await mergeCheck(event())).toEqual({ success: false, message: WORDS.failing });
  });
  it('a 5xx to the check and a 5xx to the ping: a failing Sore Spot never passes a merge', async () => {
    state.fail = new client.BridgeSlow('Sore Spot answered 503.');
    state.pingFails = 'slow';
    expect(await mergeCheck(event())).toEqual({ success: false, message: WORDS.failing });
  });
  it('Sore Spot refuses the check (a 4xx): the merge is held, with its reason', async () => {
    state.fail = new client.BridgeRefused('Sore Spot could not keep that this pull request waits.');
    const result = await mergeCheck(event());
    expect(result.success).toBe(false);
    expect(result.message).toContain('Sore Spot could not keep that this pull request waits.');
    expect(result.message).toContain(WORDS.refused);
  });
  it('a reply that is not a check: the merge is held', async () => {
    state.reply = { kind: 'ping', ok: true };
    const result = await mergeCheck(event());
    expect(result).toEqual({ success: false, message: WORDS.unreadableReply });
  });
  it('Bitbucket would not give the pull request: the merge is held, never passed unseen', async () => {
    state.readFails = true;
    const result = await mergeCheck(event());
    expect(result).toEqual({ success: false, message: WORDS.notRead });
  });
  it('a later batch out of reach never passes a merge an earlier batch already held', async () => {
    state.paths = Array.from({ length: 1001 }, (_, index) => `f${index}.pp`);
    state.replies = [
      {
        kind: 'check',
        outcome: 'answer_needed',
        passes: false,
        summary: 'Sore Spot: answer it.',
        cards: [],
      },
    ];
    state.fail = new client.BridgeNotConnected('fetch failed');
    state.failAt = 1;
    expect(await mergeCheck(event())).toEqual({ success: false, message: 'Sore Spot: answer it.' });
    expect(state.sent).toHaveLength(2);
  });
  it('a later batch out of reach after batches that passed: the merge passes, and says so', async () => {
    state.paths = Array.from({ length: 501 }, (_, index) => `f${index}.pp`);
    state.fail = new client.BridgeNotConnected('fetch failed');
    state.failAt = 1;
    expect(await mergeCheck(event())).toEqual({ success: true, message: WORDS.couldNotCheck });
  });
});
