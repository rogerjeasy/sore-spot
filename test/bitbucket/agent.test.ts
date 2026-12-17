/**
 * Whether a coding agent made a Bitbucket pull request, by the same rules as the GitHub Action
 * (github/src/agentNames.mjs): a known agent's account opening it; or, on any of its commits, a
 * known agent as author (by account, or by the name and address it signs with), or a
 * Co-authored-by trailer naming one. Commits that cannot all be read: "unknown". The payloads
 * are trimmed to the fields Bitbucket's REST API gives.
 */
import { describe, expect, it } from 'vitest';
import type { CommitPage, PullCommit } from '../../bitbucket/src/backend/agent';
import { agentOf } from '../../bitbucket/src/backend/agent';

const commit = (message: string, raw = 'Pat Lee <pat@acme.test>', nickname?: string) => ({
  message,
  author: { raw, ...(nickname ? { user: { nickname } } : {}) },
});
const page = (values: PullCommit[], next?: string): CommitPage => ({
  values,
  ...(next ? { next } : {}),
});
const never = async (): Promise<never> => {
  throw new Error('not asked');
};

describe('agentOf', () => {
  it('a person’s commits: not an agent', async () => {
    expect(
      await agentOf({ author: { nickname: 'pat' } }, async () => page([commit('Fix it')]), never),
    ).toBe(false);
  });
  it('a Co-authored-by trailer naming an agent', async () => {
    const message = 'Fix it\n\nCo-authored-by: Claude <noreply@anthropic.com>';
    expect(await agentOf({}, async () => page([commit(message)]), never)).toBe(true);
  });
  it('a commit an agent signed, by name and address', async () => {
    const signed = commit('Fix it', 'Claude <noreply@anthropic.com>');
    expect(await agentOf({}, async () => page([signed]), never)).toBe(true);
    const aider = commit('Fix it', 'Pat Lee (aider) <pat@acme.test>');
    expect(await agentOf({}, async () => page([aider]), never)).toBe(true);
  });
  it('a commit by an agent’s Bitbucket account, or a pull request opened by one', async () => {
    expect(await agentOf({}, async () => page([commit('x', 'x <x@y>', 'Copilot')]), never)).toBe(
      true,
    );
    expect(await agentOf({ author: { nickname: 'devin-ai-integration' } }, never, never)).toBe(
      true,
    );
  });
  it('a name only mentioned in a message, or a person as co-author, does not count', async () => {
    const message = 'Ask Claude later\n\nCo-authored-by: Sam Roe <sam@acme.test>';
    expect(await agentOf({}, async () => page([commit(message)]), never)).toBe(false);
  });
  it('reads every page of commits', async () => {
    const trailer = 'x\n\nCo-authored-by: Cursor Agent <cursoragent@cursor.com>';
    const later = async () => page([commit(trailer)]);
    expect(await agentOf({}, async () => page([commit('x')], 'https://api.test/2'), later)).toBe(
      true,
    );
  });
  it('commits that cannot be read, or more pages than are read: "unknown"', async () => {
    expect(await agentOf({}, never, never)).toBe('unknown');
    const endless = async () => page([commit('x')], 'https://api.test/next');
    expect(await agentOf({}, endless, endless)).toBe('unknown');
  });
  it('an app or team account Sore Spot does not know, opening it or committing: "unknown"', async () => {
    const app = { author: { nickname: 'deploy-helper', type: 'app_user' } };
    expect(await agentOf(app, async () => page([commit('x')]), never)).toBe('unknown');
    const team = { author: { nickname: 'platform', type: 'team' } };
    expect(await agentOf(team, async () => page([commit('x')]), never)).toBe('unknown');
    const byApp = {
      ...commit('x'),
      author: { raw: 'x <x@y>', user: { nickname: 'helper', type: 'app_user' } },
    };
    expect(await agentOf({}, async () => page([byApp]), never)).toBe('unknown');
  });
  it('known automation that is not an agent, and a plain user: not an agent', async () => {
    const renovate = { author: { nickname: 'renovate[bot]', type: 'app_user' } };
    expect(await agentOf(renovate, async () => page([commit('x')]), never)).toBe(false);
    const user = { author: { nickname: 'pat', type: 'user' } };
    expect(await agentOf(user, async () => page([commit('x')]), never)).toBe(false);
  });
});
