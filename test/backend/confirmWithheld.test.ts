/**
 * Healing that stalls on a mixed deployment history: the panel says why, and whoever may
 * decide is offered the owner's confirmation (E4), even on a site with deployment information.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkItemRow } from '../../src/backend/store/rows';
import type { EffectiveSettings } from '../../src/shared/settings';

const jira = vi.hoisted(() => ({ withheld: false, searched: 0, fails: false }));

vi.mock('../../src/backend/jira/deployments', () => ({
  isSearchWithheld: async () => {
    jira.searched += 1;
    if (jira.fails) throw new Error('Jira is down');
    return jira.withheld;
  },
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => true }));
vi.mock('../../src/backend/services/demoRecords', () => ({ isOwnDemoRecord: async () => false }));
vi.mock('../../src/backend/store/ledger/effects', () => ({ hasFailedEffect: async () => false }));
vi.mock('../../src/backend/store/support/settings', () => ({ readSettings: async () => ({}) }));
vi.mock('../../src/backend/services/followUps', () => ({ loadFollowUps: async () => [] }));
vi.mock('../../src/backend/services/lifecycle', () => ({ settleForWorkItem: async () => [] }));

const { confirmOffered, searchWithheldFor, withheldLine } =
  await import('../../src/backend/services/confirmLive');

const item = { id: '10', itemKey: 'OPS-1', statusCategory: 'done', declined: false } as WorkItemRow;
const settings = {
  testPipelineOn: false,
  site: { hasDeploymentInfo: true },
} as unknown as EffectiveSettings;
const waiting = { counts: false, verdict: 'awaiting_deployment' };

beforeEach(() => {
  Object.assign(jira, { withheld: false, searched: 0, fails: false });
});

describe('a verdict the search withholds', () => {
  it('offers the confirmation on a site with deployment information', async () => {
    const offer = { item, counts: false, mayDecide: true };
    expect(await confirmOffered(offer, settings)).toBe(false);
    jira.withheld = true;
    const searchWithheld = await searchWithheldFor(item, waiting, settings);
    expect(searchWithheld).toBe(true);
    expect(await confirmOffered({ ...offer, searchWithheld }, settings)).toBe(true);
  });

  it('not to whoever may not decide, nor over a change record or a recorded rollback', async () => {
    const offer = { item, counts: false, mayDecide: true, searchWithheld: true };
    expect(await confirmOffered({ ...offer, mayDecide: false }, settings)).toBe(false);
    expect(await confirmOffered({ ...offer, evidenceKind: 'E5' as const }, settings)).toBe(false);
    expect(
      await confirmOffered({ ...offer, evidenceState: 'rolled_back' as const }, settings),
    ).toBe(false);
  });

  it('asks Jira only for a done follow-up that awaits deployment, and a failure is no', async () => {
    jira.withheld = true;
    expect(await searchWithheldFor(item, { counts: true, verdict: 'deployed' }, settings)).toBe(
      false,
    );
    const noInfo = { site: { hasDeploymentInfo: false } } as unknown as EffectiveSettings;
    expect(await searchWithheldFor(item, waiting, noInfo)).toBe(false);
    expect(jira.searched).toBe(0);
    jira.fails = true;
    expect(await searchWithheldFor(item, waiting, settings)).toBe(false);
  });

  it('the panel says why the follow-up still waits, and who can confirm', () => {
    const line = withheldLine('OPS-1', undefined);
    expect(line).toContain('cannot tell that production’s succeeded');
    expect(line).toContain('can confirm it is live');
  });
});
