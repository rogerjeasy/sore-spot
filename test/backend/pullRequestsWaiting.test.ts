/**
 * Which pull requests wait for an answer on a work item: a set, one note per pull request, each
 * with its own time to live. Two pull requests named after the same work item both wait; one
 * passing leaves the other. A note that cannot be read or kept is an error, never "none waiting".
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  values: new Map<string, unknown>(),
  ttls: new Map<string, unknown>(),
  down: false,
  writesFail: false,
  now: Date.parse('2026-12-17T10:00:00.000Z'),
}));

vi.mock('@forge/kvs', () => {
  const query = () => {
    let prefix = '';
    const builder = {
      where: (_property: string, clause: { condition: string; values: string[] }) => {
        prefix = clause.values[0] ?? '';
        return builder;
      },
      limit: () => builder,
      cursor: () => builder,
      getMany: async () => {
        if (store.down) throw new Error('storage is down');
        return {
          results: [...store.values]
            .filter(([key]) => key.startsWith(prefix))
            .map(([key, value]) => ({ key, value })),
        };
      },
    };
    return builder;
  };
  return {
    kvs: {
      get: async (key: string) => {
        if (store.down) throw new Error('storage is down');
        return store.values.get(key);
      },
      set: async (key: string, value: unknown, options?: { ttl?: unknown }) => {
        if (store.writesFail) throw new Error('storage is down');
        store.values.set(key, value);
        store.ttls.set(key, options?.ttl);
      },
      delete: async (key: string) => {
        if (store.writesFail) throw new Error('storage is down');
        store.values.delete(key);
      },
      query,
    },
    WhereConditions: {
      beginsWith: (value: string) => ({ condition: 'BEGINS_WITH', values: [value] }),
    },
  };
});

const { notePullRequest, pullRequestsWaiting, waitingNotes } =
  await import('../../src/backend/store/support/pullRequests');

beforeEach(() => {
  store.values.clear();
  store.ttls.clear();
  store.down = false;
  store.writesFail = false;
  vi.useFakeTimers({ now: store.now });
});

describe('the pull requests waiting on a work item', () => {
  it('keeps every pull request that waits, not only the last', async () => {
    await notePullRequest('10', 'acme/app#12', true);
    await notePullRequest('10', 'acme/app#13', true);
    expect((await pullRequestsWaiting('10')).sort()).toEqual(['acme/app#12', 'acme/app#13']);
  });

  it('keeps each with its own time to live', async () => {
    await notePullRequest('10', 'acme/app#12', true);
    expect([...store.ttls.values()]).toEqual([{ value: 30 * 24 * 60 * 60, unit: 'SECONDS' }]);
  });

  it('takes a pull request out when its check passes, and leaves the others', async () => {
    await notePullRequest('10', 'acme/app#12', true);
    await notePullRequest('10', 'acme/app#13', true);
    await notePullRequest('10', 'acme/app#12', false);
    expect(await pullRequestsWaiting('10')).toEqual(['acme/app#13']);
  });

  it('says nothing of another work item, even one whose id starts the same', async () => {
    await notePullRequest('100', 'acme/app#12', true);
    expect(await pullRequestsWaiting('10')).toEqual([]);
  });

  it('counts a note past its time as gone, even if the store still lists it', async () => {
    await notePullRequest('10', 'acme/app#12', true);
    vi.setSystemTime(store.now + 31 * 24 * 60 * 60 * 1000);
    expect(await pullRequestsWaiting('10')).toEqual([]);
  });

  it('still reads the one note kept before the set, and clears it when that check passes', async () => {
    store.values.set('pull-request-waiting:10', 'acme/app#12');
    await notePullRequest('10', 'acme/app#13', true);
    expect((await pullRequestsWaiting('10')).sort()).toEqual(['acme/app#12', 'acme/app#13']);
    await notePullRequest('10', 'acme/app#12', false);
    expect(await pullRequestsWaiting('10')).toEqual(['acme/app#13']);
  });

  it('keeps the head commit each pull request was last checked at', async () => {
    await notePullRequest('10', 'acme/app#12', true, 'aaaaaaa1');
    await notePullRequest('10', 'acme/app#12', true, 'bbbbbbb2');
    await notePullRequest('10', 'acme/app#13', true);
    expect(await waitingNotes('10')).toEqual([
      { pullRequest: 'acme/app#12', headSha: 'bbbbbbb2' },
      { pullRequest: 'acme/app#13' },
    ]);
  });

  it('a note that cannot be read is an error, not "none waiting"', async () => {
    await notePullRequest('10', 'acme/app#12', true);
    store.down = true;
    await expect(pullRequestsWaiting('10')).rejects.toThrow('storage is down');
  });

  it('a note that cannot be kept is an error, not swallowed', async () => {
    store.writesFail = true;
    await expect(notePullRequest('10', 'acme/app#12', true)).rejects.toThrow('storage is down');
    await expect(notePullRequest('10', 'acme/app#12', false)).rejects.toThrow('storage is down');
  });
});
