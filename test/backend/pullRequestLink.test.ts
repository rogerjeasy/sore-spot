/** A public repository's pull request names the work item, never the Jira site's address. */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/backend/store/ledger/touches', () => ({ placesTouched: async () => [] }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ site: { baseUrl: 'https://acme.atlassian.net' } }),
}));
vi.mock('../../src/backend/services/check', () => ({
  check: async () => ({
    outcome: 'answer_needed',
    cards: [],
    rehearsal: false,
    matchedByPathOnly: false,
    moreCount: 0,
    workItem: { key: 'FERN-22', title: 'Faster payouts' },
  }),
}));
vi.mock('../../src/backend/services/answers', () => ({ giveAnswer: async () => undefined }));
vi.mock('../../src/backend/services/renames', () => ({ reportRename: async () => undefined }));

const { checkPullRequest } = await import('../../src/backend/services/pullRequestCheck');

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
