/**
 * Change records read as evidence (E5) and as proposed repositories, with Jira and the store
 * replaced. Each test sets up the records the reading meets.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChangeRecordFact } from '../../src/core/changeRecords';

const state = vi.hoisted(() => ({
  changes: new Map<string, ChangeRecordFact[]>(),
  readAs: [] as string[],
  failRead: false,
  roles: [] as Array<{ soreSpotId: string; workItemId: string; role: string }>,
  items: [] as Array<{
    id: string;
    itemKey: string;
    statusCategory: string;
    declined: boolean;
    reopenedAt?: string;
  }>,
  held: [] as Array<{
    workItemId: string;
    kind: string;
    state: string;
    deploymentSeq?: number;
    at?: string;
  }>,
  soreSpots: [] as Array<{ id: string; state: string; world: string; incidentId?: string }>,
  readable: new Set<string>(),
  places: [] as Array<{ soreSpotId: string; repository?: string; status: string }>,
  evidence: [] as Array<Record<string, unknown>>,
  entries: [] as Array<Record<string, unknown>>,
}));

vi.mock('../../src/backend/jira/changeRecords', () => ({
  readChangeRecords: async (ids: string[], as: string) => {
    state.readAs.push(as);
    if (state.failRead) throw new Error('Jira GET failed with 503');
    return new Map([...state.changes].filter(([id]) => ids.includes(id)));
  },
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  listRolesOf: async () => state.roles,
  listRolesOfWorkItems: async (ids: string[]) =>
    state.roles.filter((role) => ids.includes(role.workItemId)),
  findWorkItems: async (ids: string[]) =>
    state.items.filter((item) => ids.includes(item.id)).map((item) => ({ ...item, world: 'real' })),
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  latestEvidence: async (ids: string[]) => state.held.filter((row) => ids.includes(row.workItemId)),
  recordEvidence: async (row: Record<string, unknown>) => {
    state.evidence.push(row);
    return row;
  },
}));
vi.mock('../../src/backend/services/readers', () => ({
  readableIds: async (soreSpots: Array<{ id: string }>) =>
    new Set(soreSpots.map((each) => each.id).filter((id) => state.readable.has(id))),
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async (ids: string[]) => state.soreSpots.filter((each) => ids.includes(each.id)),
}));
vi.mock('../../src/backend/store/catalogue/footprint', () => ({
  listEntriesOf: async (ids: string[]) =>
    state.places.filter((place) => ids.includes(place.soreSpotId)),
  addEntry: async (entry: Record<string, unknown>) => {
    const known = state.entries.some(
      (each) => each.soreSpotId === entry.soreSpotId && each.repository === entry.repository,
    );
    if (known) return undefined;
    state.entries.push(entry);
    return entry;
  },
}));

const { noteChangeRecords, watchChangeRecords } =
  await import('../../src/backend/services/deploymentChanges');

const record = (key: string, environment: string, number: number, done = true) => ({
  id: key.replace(/\D/g, ''),
  key,
  summary: `Deployment ${number} for "acme/billing: branches:master" to ${environment}`,
  statusCategory: done ? ('done' as const) : ('in_progress' as const),
  resolved: done,
  resolution: done ? 'Done' : undefined,
  madeBy: 'app' as const,
  editedByPerson: false,
});

const TEST = record('ITO-179', 'Test', 13);
const RESOLVED = '2026-12-10T09:00:00.000Z';
const PRODUCTION = { ...record('ITO-181', 'Production', 14), resolvedAt: RESOLVED };
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

beforeEach(() => {
  state.changes = new Map();
  state.readAs = [];
  state.failRead = false;
  state.roles = [
    { soreSpotId: 's1', workItemId: 'fix', role: 'fix' },
    { soreSpotId: 's1', workItemId: 'f1', role: 'follow_up' },
  ];
  state.items = [
    { id: 'fix', itemKey: 'PLAT-11', statusCategory: 'done', declined: false },
    { id: 'f1', itemKey: 'PLAT-12', statusCategory: 'done', declined: false },
  ];
  state.held = [];
  state.soreSpots = [{ id: 's1', state: 'open', world: 'real' }];
  state.readable = new Set(['s1']);
  state.places = [{ soreSpotId: 's1', repository: 'acme/billing', status: 'approved' }];
  state.evidence = [];
  state.entries = [];
});

describe('noteChangeRecords: evidence E5', () => {
  it('a Test-only deployment is recorded as not yet in production, never as deployed', async () => {
    state.changes.set('f1', [TEST]);
    const reading = await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([
      expect.objectContaining({
        workItemId: 'f1',
        kind: 'E5',
        state: 'elsewhere',
        readHow: 'Deployed to Test by ITO-179; not yet to Production',
        deploymentSeq: 179,
      }),
    ]);
    expect(reading.lines).toEqual(['PLAT-12 · Deployed to Test by ITO-179; not yet to Production']);
  });

  it('a finished change to production is recorded as deployed, with the change named', async () => {
    state.changes.set('f1', [TEST, PRODUCTION]);
    const reading = await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([
      expect.objectContaining({
        kind: 'E5',
        state: 'successful',
        readHow: 'Deployed to Production by change ITO-181 (Deployment 14 of acme/billing:master)',
      }),
    ]);
    expect(reading.evidenceFor).toEqual(['f1']);
  });

  it('a change to production that was declined deployed nothing: no evidence', async () => {
    state.changes.set('f1', [{ ...PRODUCTION, resolution: 'Declined' }]);
    const reading = await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
    expect(reading.lines).toEqual([
      'PLAT-12 · Linked to ITO-181 (Production, Declined); none of them deployed, so nothing is deployed yet',
    ]);
  });

  it('a change closed with an outcome Sore Spot does not know is unclear', async () => {
    state.changes.set('f1', [{ ...PRODUCTION, resolution: 'Backed out' }]);
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'unclear' })]);
    expect(String(state.evidence[0]?.readHow)).toContain('“Backed out”');
  });

  it('a change a person typed in is unclear, however it reads', async () => {
    state.changes.set('f1', [{ ...PRODUCTION, madeBy: 'person' as never }]);
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'unclear' })]);
    expect(String(state.evidence[0]?.readHow)).toContain('not created by a deployment');
  });

  it('a sore spot that names no repository: unclear', async () => {
    state.places = [];
    state.changes.set('f1', [PRODUCTION]);
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'unclear' })]);
    expect(String(state.evidence[0]?.readHow)).toContain('names no repository');
  });

  it('a sore spot that names another repository: unclear, also from the pulse', async () => {
    state.places = [{ soreSpotId: 's1', repository: 'acme/mobile', status: 'approved' }];
    state.changes.set('f1', [PRODUCTION]);
    await watchChangeRecords(['f1']);
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'unclear' })]);
    expect(String(state.evidence[0]?.readHow)).toContain(
      'acme/billing is not a repository its sore spot names',
    );
  });

  it('a change a person edited after it was made is unclear', async () => {
    state.changes.set('f1', [{ ...PRODUCTION, editedByPerson: true }]);
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'unclear' })]);
    expect(String(state.evidence[0]?.readHow)).toContain('edited by a person');
  });

  it('never names another sore spot’s repository to a viewer who cannot read it', async () => {
    state.soreSpots.push({ id: 's2', state: 'open', world: 'real' });
    state.roles.push({ soreSpotId: 's2', workItemId: 'f1', role: 'follow_up' });
    state.places.push(
      { soreSpotId: 's2', repository: 'acme/billing', status: 'approved' },
      { soreSpotId: 's2', repository: 'acme/secret-vault', status: 'approved' },
    );
    state.changes.set('f1', [PRODUCTION]);
    const reading = await noteChangeRecords(['s1'], 'user');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'unclear' })]);
    expect(String(state.evidence[0]?.readHow)).not.toContain('secret-vault');
    expect(String(state.evidence[0]?.readHow)).toContain('another repository');
    expect(reading.lines.join(' ')).not.toContain('secret-vault');
    expect(reading.lines.join(' ')).toContain('another repository its sore spot names');
  });

  it('a viewer who may read the sore spot sees the repository it still waits for', async () => {
    state.places.push({ soreSpotId: 's1', repository: 'acme/mobile', status: 'approved' });
    state.changes.set('f1', [PRODUCTION]);
    const reading = await noteChangeRecords(['s1'], 'user');
    expect(reading.lines.join(' ')).toContain('acme/mobile');
    expect(String(state.evidence[0]?.readHow)).not.toContain('acme/mobile');
  });

  it('is dated by the change record’s resolution, never by when it was read', async () => {
    const resolvedAt = daysAgo(200);
    state.changes.set('f1', [{ ...PRODUCTION, resolvedAt }]);
    expect(await watchChangeRecords(['f1'])).toEqual(['f1']);
    expect(state.evidence).toEqual([
      expect.objectContaining({ kind: 'E5', state: 'successful', at: resolvedAt }),
    ]);
  });

  it('a production change Jira gives no date for heals nothing alone: it is recorded undated', async () => {
    const undated = { ...PRODUCTION, resolvedAt: undefined };
    state.changes.set('f1', [undated]);
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([
      expect.objectContaining({ kind: 'E5', state: 'unclear', deploymentSeq: 181 }),
    ]);
    expect(String(state.evidence[0]?.readHow)).toContain('no date');
  });

  it('an undated reading already recorded is not recorded again', async () => {
    const undated = { ...PRODUCTION, resolvedAt: undefined };
    state.changes.set('f1', [undated]);
    state.held = [{ workItemId: 'f1', kind: 'E5', state: 'unclear', deploymentSeq: 181 }];
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
  });

  it('an undated change that gains a date is recorded again, dated', async () => {
    state.changes.set('f1', [PRODUCTION]);
    state.held = [{ workItemId: 'f1', kind: 'E5', state: 'unclear', deploymentSeq: 181 }];
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([
      expect.objectContaining({ state: 'successful', at: RESOLVED }),
    ]);
  });

  it('a production change older than the reading on record, long before Done: unclear, dated now', async () => {
    state.changes.set('f1', [PRODUCTION]);
    state.items[1] = { ...state.items[1]!, doneAt: '2027-01-10T09:00:00.000Z' } as never;
    const later = '2026-12-12T09:00:00.000Z';
    state.held = [
      { workItemId: 'f1', kind: 'E5', state: 'elsewhere', deploymentSeq: 179, at: later },
    ];
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'unclear' })]);
    expect(String(state.evidence[0]?.readHow)).toContain('31 days before it was marked Done');
  });

  it('a production change older than the reading on record, close to Done: deployed, dated now', async () => {
    state.changes.set('f1', [PRODUCTION]);
    state.items[1] = { ...state.items[1]!, doneAt: '2026-12-11T09:00:00.000Z' } as never;
    const later = '2026-12-12T09:00:00.000Z';
    state.held = [
      { workItemId: 'f1', kind: 'E5', state: 'elsewhere', deploymentSeq: 179, at: later },
    ];
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ state: 'successful' })]);
    expect(Date.parse(String(state.evidence[0]?.at))).toBeGreaterThan(Date.parse(later));
  });

  it('a newer reading on record, then only an older Test change: elsewhere, and current', async () => {
    const testResolved = '2026-12-05T09:00:00.000Z';
    state.changes.set('f1', [{ ...TEST, resolvedAt: testResolved }]);
    state.held = [
      { workItemId: 'f1', kind: 'E5', state: 'successful', deploymentSeq: 181, at: RESOLVED },
    ];
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'elsewhere' })]);
    expect(Date.parse(String(state.evidence[0]?.at))).toBeGreaterThan(Date.parse(RESOLVED));
  });

  it('an older Test change with nothing newer on record keeps its own date', async () => {
    const testResolved = '2026-12-05T09:00:00.000Z';
    state.changes.set('f1', [{ ...TEST, resolvedAt: testResolved }]);
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ at: testResolved })]);
  });

  it('a confirmation made after the change was resolved stands: nothing is recorded', async () => {
    state.changes.set('f1', [PRODUCTION]);
    const later = '2026-12-12T09:00:00.000Z';
    state.held = [{ workItemId: 'f1', kind: 'E4', state: 'successful', at: later }];
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
  });

  it('a resolution date in the future is taken as now', async () => {
    state.changes.set('f1', [{ ...PRODUCTION, resolvedAt: '2999-01-01T00:00:00.000Z' }]);
    await noteChangeRecords(['s1'], 'app');
    expect(Date.parse(String(state.evidence[0]?.at))).toBeLessThanOrEqual(Date.now());
  });

  it('records nothing over evidence a pipeline wrote', async () => {
    state.changes.set('f1', [PRODUCTION]);
    state.held = [{ workItemId: 'f1', kind: 'E1', state: 'rolled_back' }];
    expect((await noteChangeRecords(['s1'], 'app')).evidenceFor).toEqual([]);
    expect(state.evidence).toEqual([]);
  });

  it('records nothing when the reading says what was already recorded', async () => {
    state.changes.set('f1', [PRODUCTION]);
    state.held = [{ workItemId: 'f1', kind: 'E5', state: 'successful', deploymentSeq: 181 }];
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
  });

  it('a follow-up not done in Jira gets no evidence, whatever was deployed', async () => {
    state.changes.set('f1', [PRODUCTION]);
    state.items[1] = { ...state.items[1]!, statusCategory: 'in_progress' };
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
  });

  it('a reopened follow-up takes no change finished before its reopening', async () => {
    state.changes.set('f1', [{ ...PRODUCTION, resolvedAt: '2026-12-17T01:00:00.000Z' }]);
    state.items[1] = { ...state.items[1]!, reopenedAt: '2026-12-17T05:10:00.000Z' };
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
  });

  it('a reopened follow-up takes a change finished after its reopening', async () => {
    state.changes.set('f1', [{ ...PRODUCTION, resolvedAt: '2026-12-17T07:00:00.000Z' }]);
    state.items[1] = { ...state.items[1]!, reopenedAt: '2026-12-17T05:10:00.000Z' };
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([expect.objectContaining({ kind: 'E5', state: 'successful' })]);
  });

  it('a reopened follow-up takes no change whose finishing time is unknown', async () => {
    const undated = { ...PRODUCTION, resolvedAt: undefined };
    state.changes.set('f1', [undated]);
    state.items[1] = { ...state.items[1]!, reopenedAt: '2026-12-17T05:10:00.000Z' };
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
  });

  it('the fix is never evidence: only follow-ups heal', async () => {
    state.changes.set('fix', [PRODUCTION]);
    await noteChangeRecords(['s1'], 'app');
    expect(state.evidence).toEqual([]);
  });

  it('reads as the person on a screen, and as the app in the background', async () => {
    await noteChangeRecords(['s1'], 'user');
    await noteChangeRecords(['s1'], 'app');
    expect(state.readAs).toEqual(['user', 'app']);
  });

  it('a failed read records nothing and says so', async () => {
    state.failRead = true;
    const reading = await noteChangeRecords(['s1'], 'app');
    expect(reading).toMatchObject({ failed: true, evidenceFor: [], proposed: 0 });
    expect(state.evidence).toEqual([]);
  });
});

describe('noteChangeRecords: repositories, proposed for the owner', () => {
  it('proposes the repository the fix was deployed from, whole, with the deployment named', async () => {
    state.changes.set('fix', [PRODUCTION]);
    const reading = await noteChangeRecords(['s1'], 'app');
    expect(state.entries).toEqual([
      {
        soreSpotId: 's1',
        kind: 'repo',
        repository: 'acme/billing',
        label: 'acme/billing',
        reason: 'Deployment 14 of acme/billing:master, ITO-181',
        source: 'deployment',
        status: 'proposed',
      },
    ]);
    expect(reading.proposed).toBe(1);
  });

  it('proposes each repository once, however many records name it', async () => {
    state.changes.set('fix', [TEST]);
    state.changes.set('f1', [PRODUCTION]);
    await noteChangeRecords(['s1'], 'app');
    await noteChangeRecords(['s1'], 'app');
    expect(state.entries).toHaveLength(1);
    expect(state.entries[0]?.reason).toBe('Deployment 14 of acme/billing:master, ITO-181');
  });

  it('a healed sore spot takes nothing', async () => {
    state.changes.set('fix', [PRODUCTION]);
    state.soreSpots = [{ id: 's1', state: 'healed', world: 'real' }];
    await noteChangeRecords(['s1'], 'app');
    expect(state.entries).toEqual([]);
  });

  it('a summary that is not a deployment proposes nothing', async () => {
    state.changes.set('fix', [{ ...PRODUCTION, summary: 'Rotate the database password' }]);
    const reading = await noteChangeRecords(['s1'], 'app');
    expect(state.entries).toEqual([]);
    expect(reading.lines).toEqual([]);
  });
});

describe('watchChangeRecords: the pulse asks again about work left short of production', () => {
  it('records production once it is reached', async () => {
    state.changes.set('f1', [TEST, PRODUCTION]);
    state.held = [{ workItemId: 'f1', kind: 'E5', state: 'elsewhere', deploymentSeq: 179 }];
    expect(await watchChangeRecords(['f1'])).toEqual(['f1']);
    expect(state.readAs).toEqual(['app']);
  });

  it('changes nothing while it is still only in Test', async () => {
    state.changes.set('f1', [TEST]);
    state.held = [{ workItemId: 'f1', kind: 'E5', state: 'elsewhere', deploymentSeq: 179 }];
    expect(await watchChangeRecords(['f1'])).toEqual([]);
  });

  it('reads nothing when nothing is short of production', async () => {
    expect(await watchChangeRecords([])).toEqual([]);
    expect(state.readAs).toEqual([]);
  });
});
