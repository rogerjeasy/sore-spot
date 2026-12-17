/**
 * A touch keeps only a salted one-way hash of who made it: enough to count distinct people.
 * Someone a code host names who is not an Atlassian account, such as a GitHub login, is
 * counted as a person of their own, never as everyone else nobody could name.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/kvs', () => {
  const secrets = new Map<string, unknown>();
  return {
    kvs: {
      getSecret: async (key: string) => secrets.get(key),
      setSecret: async (key: string, value: unknown) => void secrets.set(key, value),
    },
  };
});

const { actorHash } = await import('../../src/backend/requester');

describe('actorHash', () => {
  it('tells two GitHub logins apart, and keeps one login the same', async () => {
    const octocat = await actorHash({ kind: 'person', externalId: 'github:octocat' });
    const hubot = await actorHash({ kind: 'person', externalId: 'github:hubot' });
    expect(octocat).not.toBe(hubot);
    expect(await actorHash({ kind: 'person', externalId: 'github:octocat' })).toBe(octocat);
  });
  it('never confuses an outside login with nobody, or with an account of the same text', async () => {
    const nobody = await actorHash({ kind: 'person' });
    const outside = await actorHash({ kind: 'person', externalId: 'abc' });
    expect(outside).not.toBe(nobody);
    expect(outside).not.toBe(await actorHash({ kind: 'person', accountId: 'abc' }));
  });
  it('prefers the Atlassian account when there is one', async () => {
    const account = await actorHash({ kind: 'person', accountId: 'a1' });
    expect(await actorHash({ kind: 'person', accountId: 'a1', externalId: 'github:x' })).toBe(
      account,
    );
  });
  it('is never the login itself', async () => {
    expect(await actorHash({ kind: 'person', externalId: 'github:octocat' })).not.toMatch(
      /octocat/,
    );
  });
});
