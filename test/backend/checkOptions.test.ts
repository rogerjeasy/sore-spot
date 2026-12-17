/**
 * "Check a change" offers the files of the site's own sore spots to pick from. A file of an
 * incident the viewer may not open in Jira is not offered: its path and label are the story.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/backend/store/support/records', () => ({ listKnownFiles: async () => [] }));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  listSoreSpots: async () => [
    { id: 'open-one', incidentId: '1' },
    { id: 'secret-one', incidentId: '2' },
  ],
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    [
      {
        soreSpotId: 'open-one',
        kind: 'file',
        status: 'approved',
        path: 'billing/retry.py',
        label: 'Retry',
      },
      {
        soreSpotId: 'secret-one',
        kind: 'file',
        status: 'approved',
        path: 'auth/keys.py',
        label: 'Keys',
      },
    ].filter((entry) => ids.includes(entry.soreSpotId)),
}));
vi.mock('../../src/backend/jira/issues', () => ({
  // The viewer may open incident 1 only.
  searchIssues: async (jql: string) => (jql.includes('1') ? [{ id: '1' }] : []),
}));

const { readCheckOptions } = await import('../../src/backend/services/start');

describe('readCheckOptions', () => {
  it('offers only the files of incidents the viewer may open', async () => {
    const options = await readCheckOptions();
    expect(options.files.map((file) => file.path)).toEqual(['billing/retry.py']);
  });
});
