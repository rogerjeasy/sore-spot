/** One sore spot that cannot be settled does not stop the daily repair of the others. */
import { describe, expect, it, vi } from 'vitest';
vi.mock('../../src/backend/services/pipelineCoverage', () => ({
  recheckCoverageAtDone: async () => false,
  awaitingRepositories: async () => new Set(),
}));

vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async () => [
    { id: 's1', incidentId: '1', state: 'open' },
    { id: 's2', incidentId: '2', state: 'open' },
    { id: 's3', incidentId: '3', state: 'open' },
  ],
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async (soreSpots: Array<{ id: string }>) => {
    if (soreSpots[0]?.id === 's2') throw new Error('Jira did not answer');
    return [];
  },
}));
vi.mock('../../src/backend/store/catalogue/cards', () => ({
  approvedCards: async () => [{ soreSpotId: 'x' }],
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => [],
}));
vi.mock('../../src/backend/store/db', () => ({ nowIso: () => '2026-12-08T00:00:00.000Z' }));
vi.mock('../../src/backend/store/ledger/transitions', () => ({
  latestTransition: async () => undefined,
  appendTransition: async (next: object) => ({ id: 't', ...next }),
}));
vi.mock('../../src/backend/services/acceptanceTerms', () => ({
  readAcceptance: async () => undefined,
  isAcceptanceActive: () => false,
}));
vi.mock('../../src/backend/store/support/settings', () => ({ readSettings: async () => ({}) }));
vi.mock('../../src/backend/services/healing', () => ({ settleWaiting: async () => undefined }));

const { settleSoreSpots } = await import('../../src/backend/services/lifecycle');

const settings = {
  site: { installedAt: '2026-06-01T00:00:00.000Z', hasCodeHost: true, hasDeploymentInfo: true },
} as Parameters<typeof settleSoreSpots>[1]['settings'];

describe('settleSoreSpots', () => {
  it('logs a sore spot that fails and settles the rest, for the sweep', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const settled = await settleSoreSpots(['s1', 's2', 's3'], {
      cause: 'lifecycle',
      settings,
      keepGoing: true,
    });
    expect(settled.map((each) => each.soreSpotId)).toEqual(['s1', 's3']);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('s2'));
  });

  it('lets a person’s own action see the failure', async () => {
    await expect(
      settleSoreSpots(['s1', 's2', 's3'], { cause: 'lifecycle', settings }),
    ).rejects.toThrow('Jira did not answer');
  });
});
