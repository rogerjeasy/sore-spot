/**
 * Only an approved follow-up is the cure. A work item the marking rule linked as a follow-up,
 * still proposed and never approved by the sore spot's owner, asks like any other change.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  roles: [] as Array<{ soreSpotId: string; workItemId: string; role: string; status: string }>,
  aliases: [] as Array<{ entryId: string; path: string; repository?: string }>,
  renamed: [] as Array<Record<string, unknown> & { id: string }>,
}));

vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  candidateEntries: async () => [
    {
      id: 'e-b',
      soreSpotId: 'B',
      kind: 'file',
      path: 'payments/charge.ts',
      repository: 'acme/api',
      status: 'approved',
      placeKey: 'p',
    },
  ],
  entriesByIds: async (ids: string[]) => db.renamed.filter((entry) => ids.includes(entry.id)),
}));
vi.mock('../../src/backend/store/catalogue/renames', () => ({
  approvedRenamesAt: async () => db.aliases,
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async (ids: string[]) =>
    ids.map((id) => ({ id, state: 'open', incidentKey: `INC-${id}`, occurredAt: '2026-01-01' })),
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOfWorkItems: async () => db.roles,
}));
vi.mock('../../src/backend/store/ledger/touches', () => ({ touchesOfChange: async () => [] }));
vi.mock('../../src/backend/services/changes', () => ({ changeKeyOf: (id: string) => id }));

const { findTouched } = await import('../../src/backend/services/checkMatch');
const { DEFAULT_SETTINGS } = await import('../../src/shared/settings');

const change = { item: { id: 'W1', itemKey: 'DEV-1' }, services: [] } as never;
const touch = () =>
  findTouched(
    { repository: 'acme/api', paths: ['payments/charge.ts'] },
    change,
    DEFAULT_SETTINGS as never,
  );

beforeEach(() => {
  db.roles = [];
  db.aliases = [];
  db.renamed = [];
});

describe('a renamed entry', () => {
  it('is matched at its new path only while it is approved', async () => {
    db.aliases = [{ entryId: 'e-c', path: 'payments/charge.ts', repository: 'acme/api' }];
    for (const status of ['approved', 'proposed', 'removed']) {
      db.renamed = [
        {
          id: 'e-c',
          soreSpotId: 'C',
          kind: 'file',
          path: 'payments/old.ts',
          repository: 'acme/api',
          status,
          placeKey: 'q',
        },
      ];
      const touched = await touch();
      const ids = touched.found.map((found) => found.soreSpot.id).sort();
      expect(ids).toEqual(status === 'approved' ? ['B', 'C'] : ['B']);
    }
  });
});

describe('the cure needs an approved follow-up', () => {
  it('a proposed follow-up role does not make the change a cure', async () => {
    db.roles = [{ soreSpotId: 'A', workItemId: 'W1', role: 'follow_up', status: 'proposed' }];
    const touched = await touch();
    expect(touched.found.some((found) => found.isCure)).toBe(false);
    // A is not even brought in by a role nobody approved; B is matched by its file.
    expect(touched.found.map((found) => found.soreSpot.id)).toEqual(['B']);
  });
  it('an approved follow-up role makes the change the cure of that sore spot only', async () => {
    db.roles = [{ soreSpotId: 'A', workItemId: 'W1', role: 'follow_up', status: 'approved' }];
    const touched = await touch();
    const byId = new Map(touched.found.map((found) => [found.soreSpot.id, found.isCure]));
    expect(byId.get('A')).toBe(true);
    expect(byId.get('B')).toBe(false);
  });
});
