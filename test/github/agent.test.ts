/**
 * Whether a coding agent made a pull request, read from what GitHub's REST API returns: the
 * pull request's author, and every commit's author and committer, as well as the label and the
 * Co-authored-by trailers. The payloads below are trimmed copies of real ones.
 */
import { describe, expect, it } from 'vitest';
import { byAgent } from '../../github/src/agent.mjs';

interface Person {
  login: string;
  type: 'User' | 'Bot';
}
interface Signature {
  name: string;
  email: string;
}

const person = (login: string): Person => ({ login, type: 'User' });
const bot = (login: string): Person => ({ login, type: 'Bot' });

/** One entry of GET /repos/{owner}/{repo}/pulls/{number}/commits. */
const commit = (
  message: string,
  who: {
    author?: Person | null;
    committer?: Person | null;
    authorSignature?: Signature;
    committerSignature?: Signature;
  } = {},
) => ({
  sha: '6dcb09b5b57875f334f61aebed695e2e4193db5e',
  commit: {
    author: {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      date: '2026-12-16T10:00:00Z',
      ...who.authorSignature,
    },
    committer: {
      name: 'GitHub',
      email: 'noreply@github.com',
      date: '2026-12-16T10:00:00Z',
      ...who.committerSignature,
    },
    message,
  },
  author: who.author === undefined ? person('ada') : who.author,
  committer: who.committer === undefined ? person('web-flow') : who.committer,
});

const BY_HAND = commit('Faster payouts');

const run = async (
  pullRequest: Record<string, unknown>,
  commits: ReturnType<typeof commit>[] | Error = [BY_HAND],
) => {
  const log: string[] = [];
  const deps = {
    gh: {
      pullCommits: async () => {
        if (commits instanceof Error) throw commits;
        return commits;
      },
    },
    log: {
      warning: (line: string) => void log.push(line),
      notice: () => undefined,
      info: () => undefined,
      error: () => undefined,
    },
  };
  const said = await byAgent(deps as never, 'acme/app', {
    number: 12,
    title: 'FERN-22 Faster payouts',
    user: person('ada'),
    ...pullRequest,
  } as never);
  return { said, log };
};

describe('a pull request opened by an agent', () => {
  for (const [what, user] of [
    ['Copilot’s coding agent', bot('Copilot')],
    ['Copilot’s coding agent, by its app login', bot('copilot-swe-agent[bot]')],
    ['Devin', bot('devin-ai-integration[bot]')],
    ['Claude', bot('claude[bot]')],
    ['Codex', bot('chatgpt-codex-connector[bot]')],
    ['OpenHands', bot('openhands-agent')],
    ['Cursor', bot('cursor[bot]')],
  ] as const)
    it(`is an agent’s: ${what}`, async () => {
      expect((await run({ user })).said).toBe(true);
    });

  it('is an agent’s even when GitHub will not list its commits', async () => {
    const { said } = await run({ user: bot('devin-ai-integration[bot]') }, new Error('403'));
    expect(said).toBe(true);
  });
});

describe('a commit an agent wrote, on a pull request a person opened', () => {
  it('Copilot’s coding agent as the commit’s author', async () => {
    const pushed = commit('Add retry to payouts', {
      author: bot('Copilot'),
      authorSignature: {
        name: 'copilot-swe-agent[bot]',
        email: '198982749+Copilot@users.noreply.github.com',
      },
    });
    expect((await run({}, [BY_HAND, pushed])).said).toBe(true);
  });

  it('an agent as the committer, though a person is the author', async () => {
    const pushed = commit('Rebase', { committer: bot('devin-ai-integration[bot]') });
    expect((await run({}, [pushed])).said).toBe(true);
  });

  it('Cursor’s background agent, by the name and address it signs with', async () => {
    const pushed = commit('Tidy', {
      author: null,
      authorSignature: { name: 'Cursor Agent', email: 'cursoragent@cursor.com' },
    });
    expect((await run({}, [pushed])).said).toBe(true);
  });

  it('Claude Code, by the address it signs with', async () => {
    const pushed = commit('Tidy', {
      author: null,
      committerSignature: { name: 'Claude', email: 'noreply@anthropic.com' },
    });
    expect((await run({}, [pushed])).said).toBe(true);
  });

  it('a bot’s no-reply address, with no account attached', async () => {
    const pushed = commit('Tidy', {
      author: null,
      authorSignature: {
        name: 'openhands',
        email: '173398463+openhands-agent@users.noreply.github.com',
      },
    });
    expect((await run({}, [pushed])).said).toBe(true);
  });

  it('aider, which marks the name it commits under', async () => {
    const pushed = commit('Tidy', {
      authorSignature: { name: 'Ada Lovelace (aider)', email: 'ada@example.com' },
    });
    expect((await run({}, [pushed])).said).toBe(true);
  });
});

describe('not an agent', () => {
  it('a person’s pull request and commits', async () => {
    expect((await run({})).said).toBe(false);
  });

  it('a person who shares a word with an agent’s name', async () => {
    const pushed = commit('Tidy', {
      author: person('jules-martin'),
      authorSignature: { name: 'Jules Cursor', email: 'jules@claude-shannon.example' },
    });
    expect((await run({}, [pushed])).said).toBe(false);
  });

  for (const login of ['dependabot[bot]', 'renovate[bot]', 'github-actions[bot]'])
    it(`well-known automation: ${login}`, async () => {
      const pushed = commit('Bump lodash from 4.17.20 to 4.17.21', {
        author: bot(login),
        committer: person('web-flow'),
      });
      expect((await run({ user: bot(login) }, [pushed])).said).toBe(false);
    });

  it('well-known automation still counts as an agent’s when a commit names one', async () => {
    const pushed = commit('Fix\n\nCo-Authored-By: Claude <noreply@anthropic.com>', {
      author: bot('github-actions[bot]'),
    });
    expect((await run({ user: bot('github-actions[bot]') }, [pushed])).said).toBe(true);
  });
});

describe('a bot Sore Spot does not know', () => {
  it('is unknown, held as an agent’s at hands off, and the log says why', async () => {
    const { said, log } = await run({ user: bot('acme-autofix[bot]') });
    expect(said).toBe('unknown');
    expect(log.join('\n')).toContain('acme-autofix[bot]');
  });

  it('is an agent’s when its commits name a known agent', async () => {
    const pushed = commit('Fix', { author: bot('claude[bot]') });
    expect((await run({ user: bot('acme-autofix[bot]') }, [pushed])).said).toBe(true);
  });
});
