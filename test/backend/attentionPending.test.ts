/**
 * "Needs a look" lists failed changes in Jira in plain words, and says once that the site has
 * outgoing email off, instead of a row with Jira's JSON for every digest email.
 */
import { describe, expect, it, vi } from 'vitest';

const EMAIL_OFF =
  'Jira POST failed with 403: {"errorMessages":["Outgoing emails disabled."],"errors":{}}';

const state = vi.hoisted(() => ({ admin: true, rows: [] as unknown[] }));

vi.mock('../../src/backend/store/ledger/effects', () => ({
  listUnwrittenEffects: async () => state.rows,
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ isJiraAdmin: async () => state.admin }));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItems: async () => [{ id: '10', itemKey: 'WMR-6' }],
}));

vi.mock('../../src/backend/store/catalogue/footprint', () => ({ listEntriesOf: async () => [] }));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({ listSoreSpots: async () => [] }));
vi.mock('../../src/backend/store/ledger/answers', () => ({ currentAnswers: async () => [] }));
vi.mock('../../src/backend/store/ledger/touches', () => ({
  lastTouchPerEntry: async () => [],
  touchesSince: async () => [],
}));
vi.mock('../../src/backend/services/reviewView', () => ({ toListItems: async () => [] }));

const { pendingEffects } = await import('../../src/backend/services/attention');

const effect = (id: string, kind: string, lastError: string, attempts = 13, status = 'failed') => ({
  id,
  kind,
  issueId: '10',
  attempts,
  status,
  lastError,
  createdAt: '2026-12-10T00:00:00.000Z',
});

describe('pending changes in Jira', () => {
  it('folds every digest email refused for outgoing email into one line', async () => {
    state.rows = [effect('a', 'notify', EMAIL_OFF), effect('b', 'notify', EMAIL_OFF, 1)];
    expect(await pendingEffects()).toEqual({ pending: [], pendingHidden: 0, emailOff: true });
  });

  it('says other refusals in plain words, never JSON, with the real count of tries', async () => {
    state.rows = [
      effect('c', 'comment', 'Jira POST failed with 404: {"errorMessages":[]}', 2, 'pending'),
    ];
    const { pending, emailOff } = await pendingEffects();
    expect(emailOff).toBe(false);
    expect(pending).toEqual([
      expect.objectContaining({
        what: 'A comment',
        workItemKey: 'WMR-6',
        attempts: 2,
        givenUp: false,
        lastError: 'The work item is gone, or Sore Spot cannot see it.',
      }),
    ]);
  });

  it('a viewer who is not a Jira admin is told the count, and the email line', async () => {
    state.admin = false;
    state.rows = [effect('a', 'notify', EMAIL_OFF), effect('c', 'comment', 'x', 1)];
    expect(await pendingEffects()).toEqual({ pending: [], pendingHidden: 1, emailOff: true });
  });
});
