/**
 * A warm runtime may serve one site and then another. What a module keeps between invocations
 * is kept per installation: one site's secret, settings or schema never answer for another's.
 */
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({
  installation: undefined as string | undefined,
  /** Per installation: its key-value store, its settings rows, its schema runs. */
  stores: new Map<string, Map<string, unknown>>(),
  settingsRead: 0,
  migrations: 0,
  /** Another first use writes its secret between our read and our write. */
  raceWith: undefined as string | undefined,
}));

const storeOf = () => {
  const id = platform.installation ?? 'none';
  if (!platform.stores.has(id)) platform.stores.set(id, new Map());
  return platform.stores.get(id) as Map<string, unknown>;
};

vi.mock('@forge/api', () => ({
  getAppContext: () => {
    if (!platform.installation) throw new Error('Forge runtime not found.');
    return { installationAri: { installationId: platform.installation } };
  },
}));
vi.mock('@forge/kvs', () => ({
  kvs: {
    get: async (key: string) => storeOf().get(key),
    set: async (key: string, value: unknown) => void storeOf().set(key, value),
    getSecret: async (key: string) => storeOf().get(`secret:${key}`),
    setSecret: async (key: string, value: unknown, options?: { keyPolicy?: string }) => {
      if (platform.raceWith) storeOf().set(`secret:${key}`, platform.raceWith);
      if (options?.keyPolicy === 'FAIL_IF_EXISTS' && storeOf().has(`secret:${key}`))
        throw new Error('the key exists');
      storeOf().set(`secret:${key}`, value);
    },
  },
}));
vi.mock('@forge/sql', () => {
  const runner = {
    enqueue: () => runner,
    run: async () => {
      platform.migrations += 1;
      return [];
    },
  };
  return { migrationRunner: runner };
});
vi.mock('../../src/backend/store/db', () => ({
  createMapper: () => (row: unknown) => row,
  execute: async () => 1,
  nowIso: () => '2026-12-17T00:00:00.000Z',
  selectOne: async (_mapper: unknown, _query: string, params: string[]) => {
    platform.settingsRead += 1;
    if (params[0] !== 'site') return undefined;
    return { name: 'site', value: { baseUrl: `https://${platform.installation}.atlassian.net` } };
  },
}));

const { perInstallation } = await import('../../src/backend/installation');
const { actorHash } = await import('../../src/backend/requester');
const { readSettings } = await import('../../src/backend/store/support/settings');
const { ensureSchema } = await import('../../src/backend/store/schema/migrate');

const on = (installation: string | undefined) => {
  platform.installation = installation;
};

beforeEach(() => {
  platform.stores = new Map();
  platform.settingsRead = 0;
  platform.migrations = 0;
  platform.raceWith = undefined;
  on(undefined);
});

describe('perInstallation', () => {
  it('keeps a value for its own installation only', () => {
    const kept = perInstallation<string>();
    on('site-a');
    kept.set('a');
    expect(kept.get()).toBe('a');
    on('site-b');
    expect(kept.get()).toBeUndefined();
    kept.set('b');
    on('site-a');
    expect(kept.get()).toBe('a');
    kept.clear();
    expect(kept.get()).toBeUndefined();
  });

  it('keeps nothing where the platform does not name the installation', () => {
    const kept = perInstallation<string>();
    kept.set('x');
    expect(kept.get()).toBeUndefined();
  });
});

describe('the site secret behind a person’s hash', () => {
  it('is each site’s own, in a runtime that served another site first', async () => {
    on('site-a');
    const onA = await actorHash({ kind: 'person', accountId: 'p1' });
    on('site-b');
    const onB = await actorHash({ kind: 'person', accountId: 'p1' });
    expect(onB).not.toBe(onA);
    on('site-a');
    expect(await actorHash({ kind: 'person', accountId: 'p1' })).toBe(onA);
  });

  it('two first uses at once: the one that lost uses the secret that won', async () => {
    on('site-c');
    platform.raceWith = 'winner';
    const hash = await actorHash({ kind: 'person', accountId: 'p1' });
    expect(hash).toBe(createHash('sha256').update('winner:person:p1').digest('hex'));
  });
});

describe('settings and schema, per site', () => {
  it('reads another site’s settings, never the copy kept for the first', async () => {
    on('site-a');
    expect((await readSettings()).site.baseUrl).toBe('https://site-a.atlassian.net');
    on('site-b');
    expect((await readSettings()).site.baseUrl).toBe('https://site-b.atlassian.net');
    const reads = platform.settingsRead;
    on('site-a');
    await readSettings();
    expect(platform.settingsRead).toBe(reads);
  });

  it('runs a site’s migrations even when another site’s schema is ready', async () => {
    on('site-a');
    await ensureSchema();
    on('site-b');
    await ensureSchema();
    expect(platform.migrations).toBe(2);
    await ensureSchema();
    expect(platform.migrations).toBe(2);
  });
});
