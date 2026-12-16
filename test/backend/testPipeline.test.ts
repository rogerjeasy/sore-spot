/** A deployment is recorded by hand on sample data by default, never on a customer's own work. */
import { describe, expect, it, vi } from 'vitest';
import type { WorkItemRow } from '../../src/backend/store/rows';
import type { EffectiveSettings } from '../../src/shared/settings';
import { DEFAULT_SETTINGS, isTestPipelineOn } from '../../src/shared/settings';

const state = vi.hoisted(() => ({ demo: false, failed: false }));

vi.mock('../../src/backend/services/demoRecords', () => ({
  isOwnDemoRecord: async () => state.demo,
}));
vi.mock('../../src/backend/store/ledger/effects', () => ({
  hasFailedEffect: async () => state.failed,
}));
vi.mock('../../src/backend/jira/viewerReader', () => ({ canEdit: async () => true }));

const { recordsUnavailable } = await import('../../src/backend/services/confirmLive');

const settings = (pipeline: boolean): EffectiveSettings =>
  ({
    ...DEFAULT_SETTINGS,
    testPipelineOn: isTestPipelineOn(DEFAULT_SETTINGS),
    site: { hasDeploymentInfo: pipeline },
  }) as EffectiveSettings;

const item = { id: '10' } as WorkItemRow;

describe('the test pipeline', () => {
  it('is off on the site’s own follow-ups unless a Jira admin turns it on', () => {
    expect(isTestPipelineOn({ testPipeline: 'auto' })).toBe(false);
    expect(isTestPipelineOn({ testPipeline: 'off' })).toBe(false);
    expect(isTestPipelineOn({ testPipeline: 'on' })).toBe(true);
  });

  it('leaves a real follow-up on a site without a pipeline to a person’s confirmation', async () => {
    state.demo = false;
    expect(await recordsUnavailable(item, settings(false))).toBe(true);
  });

  it('still records by hand on sample data, so the heal demo works', async () => {
    state.demo = true;
    state.failed = false;
    expect(await recordsUnavailable(item, settings(false))).toBe(false);
  });
});
