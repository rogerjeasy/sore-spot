/**
 * Healing that stalls on a mixed deployment history: the panel says why, and whoever may
 * decide is offered the owner's confirmation (E4), even on a site with deployment information.
 * Never over a rollback in production: a person's word does not overrule it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkItemRow } from '../../src/backend/store/rows';
import type { EffectiveSettings } from '../../src/shared/settings';

const jira = vi.hoisted(() => ({
  facts: undefined as unknown,
  deployed: false,
  /** Incidents the viewer may not edit. */
  noRight: new Set<string>(),
  decided: [] as string[],
  searched: 0,
  fails: false,
  evidence: [] as Array<Record<string, unknown>>,
}));

vi.mock('../../src/backend/jira/deployments', () => ({
  findDeployed: async (ids: string[]) => {
    jira.searched += 1;
    if (jira.fails) throw new Error('Jira is down');
    return new Set(jira.deployed ? ids : []);
  },
  searchWithheldFacts: async () => {
    jira.searched += 1;
    if (jira.fails) throw new Error('Jira is down');
    return jira.facts;
  },
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({
  canEdit: async (id: string) => !jira.noRight.has(id),
}));
vi.mock('../../src/backend/services/demoRecords', () => ({ isOwnDemoRecord: async () => false }));
vi.mock('../../src/backend/store/ledger/effects', () => ({ hasFailedEffect: async () => false }));
vi.mock('../../src/backend/store/support/settings', () => ({
  readSettings: async () => ({ testPipelineOn: false, site: { hasDeploymentInfo: true } }),
}));
vi.mock('../../src/backend/store/catalogue/workItems', () => ({
  findWorkItem: async () => item,
  listRolesOfWorkItems: async () => [
    { role: 'follow_up', soreSpotId: 's1' },
    { role: 'follow_up', soreSpotId: 's2' },
    // A possible follow-up of a sore spot not yet reviewed: it counts there, so it heals there.
    { role: 'possible', soreSpotId: 's3' },
    // The fix of another: evidence of deployment says nothing there.
    { role: 'fix', soreSpotId: 's4' },
  ],
}));
vi.mock('../../src/backend/store/catalogue/soreSpots', () => ({
  findSoreSpots: async (ids: string[]) =>
    ids.map((id) => ({ id, incidentId: id.slice(1), world: 'real' })),
}));
vi.mock('../../src/backend/store/ledger/decisions', () => ({
  recordDecision: async (decision: { soreSpotId: string }) => {
    jira.decided.push(decision.soreSpotId);
    return {};
  },
}));
vi.mock('../../src/backend/store/ledger/evidence', () => ({
  recordEvidence: async (row: Record<string, unknown>) => void jira.evidence.push(row),
}));
vi.mock('../../src/backend/services/followUps', () => ({
  loadFollowUps: async () => [
    { item, evaluation: { counts: false, verdict: 'awaiting_deployment' } },
  ],
}));
vi.mock('../../src/backend/services/lifecycle', () => ({ settleForWorkItem: async () => [] }));

const {
  confirmLive,
  confirmOffered,
  ROLLBACK_ON_RECORD,
  searchUndatedFor,
  searchWithheldFor,
  undatedLine,
  withheldLine,
} = await import('../../src/backend/services/confirmLive');

const item = {
  id: '10',
  itemKey: 'OPS-1',
  statusCategory: 'done',
  declined: false,
  world: 'real',
} as WorkItemRow;
const settings = {
  testPipelineOn: false,
  site: { hasDeploymentInfo: true },
} as unknown as EffectiveSettings;
const waiting = { counts: false, verdict: 'awaiting_deployment' };
const MIXED = { production: true, successful: true, rolledBack: false, onlyProduction: false };
const PRODUCTION_ROLLBACK = { ...MIXED, rolledBack: true, onlyProduction: true };
const ROLLBACK_ELSEWHERE = { ...MIXED, rolledBack: true, onlyProduction: false };

beforeEach(() => {
  Object.assign(jira, {
    facts: undefined,
    deployed: false,
    noRight: new Set(),
    decided: [],
    searched: 0,
    fails: false,
    evidence: [],
  });
});

describe('a deployment long before Done', () => {
  it('offers the confirmation, even where a pipeline reports to Jira', async () => {
    const offer = { item, counts: false, mayDecide: true, evidenceKind: 'E6' as const };
    expect(await confirmOffered(offer, settings)).toBe(false);
    expect(await confirmOffered({ ...offer, deployedBeforeDone: true }, settings)).toBe(true);
    expect(
      await confirmOffered({ ...offer, deployedBeforeDone: true, mayDecide: false }, settings),
    ).toBe(false);
  });
});

describe('a sore spot spanning several repositories', () => {
  it('offers its owner the confirmation, done, whatever a pipeline reported', async () => {
    const offer = { item, counts: false, mayDecide: true, spansRepositories: true };
    expect(await confirmOffered(offer, settings)).toBe(true);
    expect(
      await confirmOffered({ ...offer, evidenceKind: 'E6', evidenceState: 'successful' }, settings),
    ).toBe(true);
    expect(await confirmOffered({ ...offer, mayDecide: false }, settings)).toBe(false);
  });
  it('never over a rollback on record', async () => {
    const offer = { item, counts: false, mayDecide: true, spansRepositories: true };
    expect(
      await confirmOffered(
        { ...offer, evidenceKind: 'E6', evidenceState: 'rolled_back' },
        settings,
      ),
    ).toBe(false);
  });
});

describe('a verdict the search withholds', () => {
  it('offers the confirmation on a site with deployment information', async () => {
    const offer = { item, counts: false, mayDecide: true };
    expect(await confirmOffered(offer, settings)).toBe(false);
    jira.facts = MIXED;
    const searchWithheld = await searchWithheldFor(item, waiting, settings);
    expect(searchWithheld).toEqual({ rolledBack: false, onlyProduction: false });
    expect(await confirmOffered({ ...offer, searchWithheld }, settings)).toBe(true);
  });

  it('never over a production rollback the search still sees', async () => {
    jira.facts = PRODUCTION_ROLLBACK;
    const searchWithheld = await searchWithheldFor(item, waiting, settings);
    const offer = { item, counts: false, mayDecide: true, searchWithheld };
    expect(await confirmOffered(offer, settings)).toBe(false);
    await expect(confirmLive('10', 'I checked production', { name: 'Pat' })).rejects.toThrow(
      'last resort',
    );
    expect(jira.evidence).toEqual([]);
    expect(withheldLine('OPS-1', undefined, searchWithheld!)).toContain(
      'one that was rolled back, and its search cannot tell which came last',
    );
  });

  it('a rollback that may have been elsewhere is said, and the confirmation keeps it', async () => {
    jira.facts = ROLLBACK_ELSEWHERE;
    const searchWithheld = await searchWithheldFor(item, waiting, settings);
    expect(withheldLine('OPS-1', undefined, searchWithheld!)).toContain(
      'A deployment of it was also rolled back, perhaps in production.',
    );
    await confirmLive('10', 'I checked production', { name: 'Pat' });
    expect(jira.evidence[0]).toMatchObject({ kind: 'E4', deploymentSeq: ROLLBACK_ON_RECORD });
  });

  it('a confirmation with no rollback on record is watched for one', async () => {
    jira.facts = MIXED;
    await confirmLive('10', 'I checked production', { name: 'Pat' });
    expect(jira.evidence[0]).toMatchObject({ kind: 'E4', deploymentSeq: 0 });
  });

  it('not to whoever may not decide, nor over a change record or a recorded rollback', async () => {
    const offer = { item, counts: false, mayDecide: true, searchWithheld: MIXED };
    expect(await confirmOffered({ ...offer, mayDecide: false }, settings)).toBe(false);
    expect(await confirmOffered({ ...offer, evidenceKind: 'E5' as const }, settings)).toBe(false);
    expect(
      await confirmOffered(
        { ...offer, evidenceKind: 'E5' as const, evidenceState: 'unclear' as const },
        settings,
      ),
    ).toBe(true);
    expect(
      await confirmOffered({ ...offer, evidenceState: 'rolled_back' as const }, settings),
    ).toBe(false);
  });

  it('an unclear change record never overrules a production rollback the search withholds', async () => {
    const offer = {
      item,
      counts: false,
      mayDecide: true,
      evidenceKind: 'E5' as const,
      evidenceState: 'unclear' as const,
    };
    expect(await confirmOffered(offer, settings)).toBe(true);
    expect(await confirmOffered({ ...offer, searchWithheld: PRODUCTION_ROLLBACK }, settings)).toBe(
      false,
    );
  });

  it('asks Jira only for a done follow-up that awaits deployment, and a failure is no', async () => {
    jira.facts = MIXED;
    expect(
      await searchWithheldFor(item, { counts: true, verdict: 'deployed' }, settings),
    ).toBeUndefined();
    const noInfo = { site: { hasDeploymentInfo: false } } as unknown as EffectiveSettings;
    expect(await searchWithheldFor(item, waiting, noInfo)).toBeUndefined();
    expect(jira.searched).toBe(0);
    jira.fails = true;
    expect(await searchWithheldFor(item, waiting, settings)).toBeUndefined();
  });

  it('the panel says why the follow-up still waits, and who can confirm', () => {
    const line = withheldLine('OPS-1', undefined, MIXED);
    expect(line).toContain('cannot tell that production’s succeeded');
    expect(line).toContain('can confirm it is live');
  });
});

describe('a production rollback the search withholds', () => {
  it('vetoes every reason to confirm', async () => {
    const offer = { item, counts: false, mayDecide: true, searchWithheld: PRODUCTION_ROLLBACK };
    for (const reason of [
      { deployedBeforeDone: true },
      { evidenceKind: 'E5' as const, evidenceState: 'unclear' as const },
      { undatedDeployment: true },
      { deployedBeforeDone: true, evidenceKind: 'E6' as const },
    ]) {
      expect(await confirmOffered({ ...offer, ...reason }, settings)).toBe(false);
      const without = { ...offer, ...reason, searchWithheld: undefined };
      expect(await confirmOffered(without, settings)).toBe(true);
    }
  });
});

describe('a deployment Jira cannot date', () => {
  it('one on record before Sore Spot first looked is found, and offers the confirmation', async () => {
    jira.deployed = true;
    expect(await searchUndatedFor(item, waiting, settings)).toBe(true);
    const offer = { item, counts: false, mayDecide: true };
    expect(await confirmOffered({ ...offer, undatedDeployment: true }, settings)).toBe(true);
    expect(
      await confirmOffered({ ...offer, undatedDeployment: true, mayDecide: false }, settings),
    ).toBe(false);
    await confirmLive('10', 'I checked production', { name: 'Pat' });
    expect(jira.evidence[0]).toMatchObject({ kind: 'E4', state: 'successful' });
  });
  it('one the pulse can date is left to the pulse', async () => {
    jira.deployed = true;
    const looked = { ...item, deploymentLookedAt: '2026-06-01T00:00:00.000Z' } as WorkItemRow;
    expect(await searchUndatedFor(looked, waiting, settings)).toBe(false);
    expect(jira.searched).toBe(0);
    const reopened = { ...looked, reopenedAt: '2026-07-01T00:00:00.000Z' } as WorkItemRow;
    expect(await searchUndatedFor(reopened, waiting, settings)).toBe(true);
  });
  it('none found, a failed search, or a site with no deployments, is no', async () => {
    expect(await searchUndatedFor(item, waiting, settings)).toBe(false);
    const noInfo = { site: { hasDeploymentInfo: false } } as unknown as EffectiveSettings;
    jira.deployed = true;
    expect(await searchUndatedFor(item, waiting, noInfo)).toBe(false);
    jira.fails = true;
    expect(await searchUndatedFor(item, waiting, settings)).toBe(false);
  });
  it('the panel says plainly why it waits', () => {
    const line = undatedLine('WMR-6', undefined);
    expect(line).toContain('Jira has a production deployment of WMR-6 that Sore Spot cannot date');
    expect(line).toContain('can confirm the fix is live');
  });
});

describe('who may confirm a follow-up of several incidents', () => {
  it('needs the right to edit every incident it heals, not just one of them', async () => {
    jira.facts = MIXED;
    jira.noRight = new Set(['2']);
    await expect(confirmLive('10', 'I checked production', { name: 'Pat' })).rejects.toThrow(
      'last resort',
    );
    expect(jira.evidence).toEqual([]);
    jira.noRight = new Set();
    await confirmLive('10', 'I checked production', { name: 'Pat' });
    expect(jira.evidence).toHaveLength(1);
  });
  it('a possible follow-up of an incident not yet reviewed is one it heals too', async () => {
    jira.facts = MIXED;
    jira.noRight = new Set(['3']);
    await expect(confirmLive('10', 'I checked production', { name: 'Pat' })).rejects.toThrow(
      'last resort',
    );
    jira.noRight = new Set(['4']);
    await confirmLive('10', 'I checked production', { name: 'Pat' });
    expect(jira.decided).toEqual(['s1', 's2', 's3']);
  });
});
