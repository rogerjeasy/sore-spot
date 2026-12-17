/**
 * The seen-head key is made on first use. Two first uses at once must end with one key: it is
 * written only if absent, and the use that lost reads the one that won, so a token made by
 * either verifies.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  secrets: new Map<string, unknown>(),
  /** Reads that found nothing, held until both first uses have read. */
  gate: undefined as undefined | Promise<void>,
}));

vi.mock('@forge/kvs', () => ({
  kvs: {
    getSecret: async (key: string) => {
      const found = store.secrets.get(key);
      if (found === undefined && store.gate) await store.gate;
      return found;
    },
    setSecret: async (key: string, value: unknown, options?: { keyPolicy?: string }) => {
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && store.secrets.has(key))
        throw new Error('KEY_ALREADY_EXISTS');
      store.secrets.set(key, value);
    },
  },
}));

const { tokenOf } = await import('../../src/backend/services/seenTokens');

beforeEach(() => {
  store.secrets = new Map();
  store.gate = undefined;
});

describe('the seen-head key, made on first use', () => {
  it('two first uses at once make one key: both tokens are the same', async () => {
    let open = () => undefined as void;
    store.gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const first = tokenOf('7', 'abc');
    const second = tokenOf('7', 'abc');
    await new Promise((resolve) => setTimeout(resolve, 0));
    open();
    const [a, b] = await Promise.all([first, second]);
    expect(a).toBe(b);
    expect(await tokenOf('7', 'abc')).toBe(a);
  });
});
