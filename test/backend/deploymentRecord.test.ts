/** What Sore Spot writes into Jira's deployment records: who made each one, said plainly. */
import { describe, expect, it, vi } from 'vitest';
import type { DeploymentRecord } from '../../src/backend/jira/deployments';

vi.mock('@forge/api', () => ({ route: () => ({}) }));
vi.mock('../../src/backend/jira/client', () => ({ jiraPost: async () => ({}) }));
vi.mock('../../src/backend/jira/issues', () => ({ searchIssues: async () => [] }));

const { toPayload } = await import('../../src/backend/jira/deployments');

const BY_HAND: DeploymentRecord = {
  issueId: '10015',
  issueKey: 'FERN-15',
  state: 'successful',
  sequence: 1_765_000_000,
  recordedBy: 'Ada',
  siteUrl: 'https://acme.atlassian.net',
};

const REPORTED: DeploymentRecord = {
  ...BY_HAND,
  sequence: 9_876_543_210,
  recordedBy: 'GitHub Actions',
  reported: {
    provider: 'GitHub Actions',
    pipeline: 'acme/app workflow Deploy',
    line: 'Reported by GitHub Actions, acme/app workflow Deploy run 42',
    link: 'https://github.com/acme/app/actions/runs/9876543210',
    environment: 'Prod EU',
  },
};

describe('toPayload', () => {
  it('a hand-made record says it was made by hand, by whom, and that no pipeline ran', () => {
    expect(toPayload(BY_HAND)).toMatchObject({
      displayName: 'Deployment of FERN-15, recorded by hand',
      description: expect.stringMatching(/by hand by Ada.*No pipeline ran/),
      pipeline: { id: 'sore-spot-test-pipeline' },
      environment: { id: 'production', type: 'production' },
    });
  });
  it('a pipeline’s record names the pipeline, links its run, and keeps its environment', () => {
    expect(toPayload(REPORTED)).toMatchObject({
      deploymentSequenceNumber: 9_876_543_210,
      displayName: 'Deployment of FERN-15, reported by GitHub Actions',
      url: 'https://github.com/acme/app/actions/runs/9876543210',
      description:
        "Reported by GitHub Actions, acme/app workflow Deploy run 42. Sent through Sore Spot's paired bridge.",
      pipeline: {
        id: 'sore-spot-bridge:acme/app workflow Deploy',
        displayName: 'acme/app workflow Deploy',
        url: 'https://github.com/acme/app/actions/runs/9876543210',
      },
      environment: { id: 'prod-eu', displayName: 'Prod EU', type: 'production' },
      associations: [{ associationType: 'issueIdOrKeys', values: ['FERN-15'] }],
    });
    expect(JSON.stringify(toPayload(REPORTED))).not.toMatch(/by hand/);
  });
  it('a pipeline’s rollback says so', () => {
    expect(toPayload({ ...REPORTED, state: 'rolled_back' })).toMatchObject({
      displayName: 'Rollback of FERN-15, reported by GitHub Actions',
      state: 'rolled_back',
    });
  });
});
