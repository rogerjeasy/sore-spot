/**
 * The Bitbucket card's answer names the pull request and the commit it was given at, as the
 * merge check does, so an agent's answer stands only for the commit a person confirmed. A
 * refusal on the card is said as one: never "it does not hold the merge".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sent: [] as Array<Record<string, unknown>>,
  fail: undefined as unknown,
}));

vi.mock('../../bitbucket/src/backend/bridgeClient', async () => {
  const { PlainError } = await import('../../bitbucket/src/shared/api');
  return {
    BridgeUnreachable: class BridgeUnreachable extends Error {},
    BridgeSlow: class BridgeSlow extends Error {},
    BridgeRefused: class BridgeRefused extends PlainError {},
    callBridge: async (_pairing: unknown, request: Record<string, unknown>) => {
      state.sent.push(request);
      if (state.fail) throw state.fail;
      return { kind: 'check', outcome: 'note', passes: true, summary: 'go ahead', cards: [] };
    },
  };
});
vi.mock('../../bitbucket/src/backend/pairing', () => ({
  readPairing: async () => ({ url: 'https://x.test/?pairing=0123456789abcdef', secret: 's' }),
}));
vi.mock('../../bitbucket/src/backend/pullRequest', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readChange: async () => ({
    repository: 'acme/app',
    pullRequestId: 7,
    headSha: 'feedc0ffee12',
    paths: ['a.pp'],
    renames: [],
    workItemKey: 'WMR-110',
    byAgent: 'unknown',
    title: 'WMR-110',
    workItemKeys: ['WMR-110'],
    keptPaths: ['a.pp'],
    cut: false,
  }),
}));

const client = await import('../../bitbucket/src/backend/bridgeClient');
const { answerOnCard, readCard } = await import('../../bitbucket/src/backend/card');
const { WORDS } = await import('../../bitbucket/src/shared/words');

const REF = { workspaceId: '{w}', repositoryId: '{r}', pullRequestId: 7 };

beforeEach(() => {
  state.sent = [];
  state.fail = undefined;
});

describe('the Bitbucket card', () => {
  it('an answer names the pull request and the commit it is given at', async () => {
    await answerOnCard(REF, { soreSpotId: 's1', answer: 'not_affected', reason: 'docs' }, 'p1');
    expect(state.sent[0]).toMatchObject({
      kind: 'answer',
      repository: 'acme/app',
      pullRequest: 7,
      headSha: 'feedc0ffee12',
    });
  });
  it('the answer carries who made the pull request, as the merge check sends it', async () => {
    await answerOnCard(REF, { soreSpotId: 's1', answer: 'not_affected', reason: 'docs' }, 'p1');
    expect(state.sent[0]).toMatchObject({ kind: 'answer', byAgent: 'unknown' });
  });
  it('a refusal is said as one; only Sore Spot out of reach says the merge is not held', async () => {
    state.fail = new client.BridgeRefused('Sore Spot refused this (403).');
    const refused = await readCard(REF);
    expect(refused.problem).toContain('Sore Spot refused this (403).');
    expect(refused.problem).not.toContain(WORDS.couldNotCheck);
    state.fail = new client.BridgeUnreachable('Sore Spot answered 503.');
    expect((await readCard(REF)).problem).toContain(WORDS.couldNotCheck);
  });
});
