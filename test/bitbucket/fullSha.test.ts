/**
 * The head commit a Bitbucket answer is bound to is always the whole hash: Bitbucket's pull
 * request API gives 12 characters, which are resolved through the commit API before use.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const WHOLE = 'abcdef0123456789abcdef0123456789abcdef01';
const net = vi.hoisted(() => ({ reply: undefined as unknown, calls: [] as string[], ok: true }));
vi.mock('../../bitbucket/node_modules/@forge/api', () => ({
  default: {
    asApp: () => ({
      requestBitbucket: (path: string) => {
        net.calls.push(String(path));
        return Promise.resolve({
          ok: net.ok,
          status: net.ok ? 200 : 404,
          json: async () => net.reply,
        });
      },
    }),
  },
  route: (parts: TemplateStringsArray, ...values: unknown[]) =>
    parts.reduce((out, part, i) => out + part + (i < values.length ? String(values[i]) : ''), ''),
  routeFromAbsolute: (url: string) => url,
}));

const { fullSha, commitHash } = await import('../../bitbucket/src/backend/pullRequest');
const REF = { workspaceId: '{w}', repositoryId: '{r}', pullRequestId: 7 };

beforeEach(() => {
  net.reply = undefined;
  net.calls = [];
  net.ok = true;
});

describe('the head commit', () => {
  it('keeps a whole hash whole, and never cuts it', async () => {
    expect(commitHash(WHOLE.toUpperCase())).toBe(WHOLE);
    expect(await fullSha(REF, WHOLE)).toBe(WHOLE);
    expect(net.calls).toEqual([]);
  });
  it('resolves a 12-character hash through the commit API', async () => {
    net.reply = { hash: WHOLE };
    expect(await fullSha(REF, WHOLE.slice(0, 12))).toBe(WHOLE);
    expect(net.calls[0]).toContain(`/commit/${WHOLE.slice(0, 12)}`);
  });
  it('throws when it cannot resolve one, or the answer is another commit: the merge is held', async () => {
    net.reply = { hash: 'f'.repeat(40) };
    await expect(fullSha(REF, WHOLE.slice(0, 12))).rejects.toThrow();
    net.ok = false;
    await expect(fullSha(REF, WHOLE.slice(0, 12))).rejects.toThrow();
  });
  it('a pull request with no head named sends none', async () => {
    expect(await fullSha(REF, undefined)).toBeUndefined();
  });
});
