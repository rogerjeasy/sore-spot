/** A public repository's pull request names the work item, never the Jira site's address. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/backend/store/ledger/touches', () => ({ placesTouched: async () => [] }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ site: { baseUrl: 'https://acme.atlassian.net' } }),
}));
const seen = vi.hoisted(() => ({
  inputs: [] as Array<Record<string, unknown>>,
  answers: [] as Array<Record<string, unknown>>,
}));
vi.mock('../../src/backend/services/check', () => ({
  check: async (input: Record<string, unknown>) => (
    seen.inputs.push(input),
    {
      outcome: 'answer_needed',
      cards: [],
      rehearsal: false,
      matchedByPathOnly: false,
      moreCount: 0,
      workItem: { key: 'FERN-22', title: 'Faster payouts' },
    }
  ),
}));
vi.mock('../../src/backend/services/answers', () => ({
  giveAnswer: async (input: Record<string, unknown>) => void seen.answers.push(input),
}));
vi.mock('../../src/backend/services/renames', () => ({ reportRename: async () => undefined }));

const { answerPullRequest, checkPullRequest } =
  await import('../../src/backend/services/pullRequestCheck');

const request = {
  kind: 'check' as const,
  repository: 'acme/app',
  paths: ['a.py'],
  renames: [],
  workItemKey: 'FERN-22',
};

describe('the work item link on a pull request', () => {
  it('a private repository gets the link to the work item', async () => {
    const reply = await checkPullRequest(request, {}, { publicRepository: false });
    expect(reply.workItemLink).toBe('https://acme.atlassian.net/browse/FERN-22');
  });

  it('a public repository gets the key alone', async () => {
    const reply = await checkPullRequest(request, {}, { publicRepository: true });
    expect(reply.workItemKey).toBe('FERN-22');
    expect(reply.workItemLink).toBeUndefined();
    expect(JSON.stringify(reply)).not.toContain('atlassian.net');
  });
});

describe('which pull request, and who made it', () => {
  it('the check knows its pull request as owner/name#number, and an older Action’s as none', async () => {
    seen.inputs = [];
    await checkPullRequest({ ...request, pullRequest: 12 }, {}, { publicRepository: false });
    await checkPullRequest(request, {}, { publicRepository: false });
    expect(seen.inputs[0]?.pullRequest).toBe('acme/app#12');
    expect(seen.inputs[1]?.pullRequest).toBeUndefined();
  });
  it('a pull request an agent made is checked as an agent’s change, so hands off holds', async () => {
    seen.inputs = [];
    await checkPullRequest({ ...request, byAgent: true }, {}, { publicRepository: false });
    await checkPullRequest(request, {}, { publicRepository: false });
    expect(seen.inputs[0]?.actor).toMatchObject({ kind: 'agent' });
    expect(seen.inputs[1]?.actor).toMatchObject({ kind: 'person' });
  });
  it('a pull request whose commits could not be read is held as an agent’s at hands off', async () => {
    seen.inputs = [];
    await checkPullRequest({ ...request, byAgent: 'unknown' }, {}, { publicRepository: false });
    expect(seen.inputs[0]?.actor).toMatchObject({ kind: 'person' });
    expect(seen.inputs[0]?.maybeAgent).toBe(true);
  });
  it('only a check sent whole may clear the pull request’s note', async () => {
    seen.inputs = [];
    await checkPullRequest(
      { ...request, pullRequest: 12, batches: 1 },
      {},
      { publicRepository: false },
    );
    await checkPullRequest(
      { ...request, pullRequest: 12, batches: 3 },
      {},
      { publicRepository: false },
    );
    await checkPullRequest({ ...request, pullRequest: 12 }, {}, { publicRepository: false });
    expect(seen.inputs.map((input) => input.wholeChange)).toEqual([true, undefined, undefined]);
  });
  it('an answer on a pull request is given for that pull request', async () => {
    seen.answers = [];
    await answerPullRequest(
      {
        kind: 'answer',
        repository: 'acme/app',
        paths: ['a.py'],
        workItemKey: 'FERN-22',
        soreSpotId: 's1',
        answer: 'not_affected',
        reason: 'docs',
        pullRequest: 7,
        headSha: 'abcdef12',
      },
      {},
      { publicRepository: false },
    );
    expect(seen.answers[0]?.pullRequest).toBe('acme/app#7');
    expect(seen.answers[0]?.headSha).toBe('abcdef12');
  });
  it('after an answer on the card, the reply is checked with the agent flag the merge check uses', async () => {
    seen.inputs = [];
    await answerPullRequest(
      {
        kind: 'answer',
        repository: 'acme/app',
        paths: ['a.py'],
        workItemKey: 'FERN-22',
        soreSpotId: 's1',
        answer: 'not_affected',
        reason: 'docs',
        pullRequest: 7,
        headSha: 'abcdef12',
        byAgent: 'unknown',
      },
      {},
      { publicRepository: false },
    );
    expect(seen.inputs[0]?.maybeAgent).toBe(true);
  });
  it('the check carries the head commit, so a new one on an agent’s pull request asks again', async () => {
    seen.inputs = [];
    await checkPullRequest(
      { ...request, pullRequest: 12, headSha: 'abcdef12', byAgent: true },
      {},
      { publicRepository: false },
    );
    expect(seen.inputs[0]?.headSha).toBe('abcdef12');
  });
});
