/**
 * The Bitbucket app on a large pull request: every page of files read, or said to be unread;
 * the paths sent 500 a request; and a change too large to see whole does not pass.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BridgeCheckReply } from '../../src/shared/bridge/protocol';

const sent: Array<Record<string, unknown>> = [];
const replies: unknown[] = [];

vi.mock('../../bitbucket/src/backend/bridgeClient', () => ({
  BridgeUnreachable: class extends Error {},
  callBridge: async (_pairing: unknown, request: Record<string, unknown>) => {
    sent.push(request);
    return replies.shift();
  },
}));

const { checkChange, TooManyFiles } = await import('../../bitbucket/src/backend/mergeCheck');
const { MAX_PAGES, readPages } = await import('../../bitbucket/src/backend/pullRequest');

const PAIRING = { url: 'https://bridge.test/x', secret: 's'.repeat(64) };
const change = (paths: string[], cut = false) => ({
  repository: 'acme/app',
  pullRequestId: 7,
  paths,
  renames: [],
  workItemKey: 'FERN-22',
  title: 'FERN-22 Move everything',
  workItemKeys: ['FERN-22'],
  keptPaths: paths,
  cut,
});
const reply = (outcome: string, passes: boolean, cards: unknown[] = []): BridgeCheckReply =>
  ({
    kind: 'check',
    outcome,
    passes,
    summary: `Sore Spot: ${outcome}.`,
    cards,
  }) as BridgeCheckReply;

beforeEach(() => {
  sent.length = 0;
  replies.length = 0;
});

describe('readPages', () => {
  it('reads every page, and says when pages were left unread', async () => {
    const page = (n: number, more: boolean) => ({
      values: [{ new: { path: `f${n}` } }],
      next: more ? `https://api.test/page/${n + 1}` : undefined,
    });
    const all = await readPages(page(1, true), async (url) =>
      page(Number(url.split('/').pop()), false),
    );
    expect(all).toMatchObject({ cut: false });
    expect(all.entries).toHaveLength(2);
    const endless = await readPages(page(1, true), async (url) =>
      page(Number(url.split('/').pop()), true),
    );
    expect(endless.cut).toBe(true);
    expect(endless.entries).toHaveLength(MAX_PAGES);
  });
});

describe('checkChange', () => {
  it('sends 500 paths a request, and a sore spot past the first 500 holds the merge', async () => {
    const paths = Array.from({ length: 700 }, (_, index) => `f${index}.ts`);
    replies.push(
      reply('nothing', true),
      reply('answer_needed', false, [{ soreSpotId: 'B', lines: [], answerable: true }]),
    );
    const combined = await checkChange(PAIRING, change(paths));
    expect(sent.map((request) => (request.paths as string[]).length)).toEqual([500, 200]);
    expect(combined.passes).toBe(false);
    expect(combined.cards).toHaveLength(1);
  });
  it('a change too large to see whole is not sent, and does not pass', async () => {
    await expect(checkChange(PAIRING, change(['a.ts'], true))).rejects.toBeInstanceOf(TooManyFiles);
    expect(sent).toHaveLength(0);
  });
  it('an answer goes with the first batch; the rest are checks', async () => {
    const paths = Array.from({ length: 501 }, (_, index) => `f${index}.ts`);
    replies.push(reply('note', true));
    const first = vi.fn(async () => reply('note', true));
    const combined = await checkChange(PAIRING, change(paths), first);
    expect(first).toHaveBeenCalledWith({ paths: paths.slice(0, 500), renames: [] });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: 'check', paths: ['f500.ts'] });
    expect(combined.passes).toBe(true);
  });
});
