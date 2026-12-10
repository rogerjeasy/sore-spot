/**
 * Deployment records and deployment evidence.
 *
 * Jira tells an app nothing when a deployment succeeds, so evidence E1 is read by search.
 * The test pipeline writes one record into Jira's own deployment records, where a team's
 * real pipeline will write once it is connected (architecture, section 7.4).
 */
import { route } from '@forge/api';
import type { DeploymentState } from '../../shared/domain';
import { jiraPost } from './client';
import { searchIssues } from './issues';

export const TEST_PIPELINE = {
  id: 'sore-spot-test-pipeline',
  name: 'Sore Spot test pipeline (recorded by hand)',
  environmentId: 'production',
  environmentName: 'Production',
} as const;

export interface DeploymentRecord {
  issueId: string;
  issueKey: string;
  state: DeploymentState;
  /** The same number for a deployment and its later rollback. */
  sequence: number;
  recordedBy: string;
  siteUrl: string;
}

interface BulkResponse {
  acceptedDeployments?: unknown[];
  rejectedDeployments?: Array<{ errors?: Array<{ message?: string }> }>;
}

function toPayload(record: DeploymentRecord): unknown {
  const issueUrl = `${record.siteUrl}/browse/${record.issueKey}`;
  const verb = record.state === 'successful' ? 'Deployment' : 'Rollback';
  return {
    deploymentSequenceNumber: record.sequence,
    updateSequenceNumber: Date.now(),
    associations: [{ associationType: 'issueIdOrKeys', values: [record.issueKey] }],
    displayName: `${verb} of ${record.issueKey}, recorded by hand`,
    url: issueUrl,
    description: `${verb} recorded by hand by ${record.recordedBy}, through the Sore Spot test pipeline. No pipeline ran.`,
    lastUpdated: new Date().toISOString(),
    state: record.state,
    pipeline: { id: TEST_PIPELINE.id, displayName: TEST_PIPELINE.name, url: issueUrl },
    environment: {
      id: TEST_PIPELINE.environmentId,
      displayName: TEST_PIPELINE.environmentName,
      type: 'production',
    },
    schemaVersion: '1.0',
  };
}

/** Submits one deployment record, as a pipeline would. Throws when Jira rejects it. */
export async function submitDeployment(record: DeploymentRecord): Promise<void> {
  const response = await jiraPost<BulkResponse>('app', route`/rest/deployments/0.1/bulk`, {
    deployments: [toPayload(record)],
  });
  const rejection = response.rejectedDeployments?.[0]?.errors?.[0]?.message;
  if (rejection) throw new Error(`Jira rejected the deployment record: ${rejection}`);
}

const PRODUCTION = 'deploymentEnvironmentType ~ "production"';
const LIMIT = 200;

/** Ids per search: well inside JQL's length limit, so no follow-up is left unasked. */
const IDS_PER_SEARCH = 50;

async function idsMatching(issueIds: readonly string[], condition: string): Promise<Set<string>> {
  const ids = [...new Set(issueIds)];
  const found = new Set<string>();
  for (let start = 0; start < ids.length; start += IDS_PER_SEARCH) {
    const batch = ids.slice(start, start + IDS_PER_SEARCH);
    const jql = `issue in (${batch.join(', ')}) AND ${condition}`;
    for (const issue of await searchIssues(jql, {
      as: 'app',
      limit: Math.min(LIMIT, batch.length),
    }))
      found.add(issue.id);
  }
  return found;
}

/** Evidence E1: which of these follow-ups have a successful deployment to production? */
export const findDeployed = (issueIds: readonly string[]): Promise<Set<string>> =>
  idsMatching(issueIds, `${PRODUCTION} AND deploymentState ~ "successful"`);

export const findRolledBack = (issueIds: readonly string[]): Promise<Set<string>> =>
  idsMatching(issueIds, `${PRODUCTION} AND deploymentState ~ "rolled_back"`);

/** "Does this follow-up have code?", as Jira's search can say it: commits or not. */
export const findWithCommits = (issueIds: readonly string[]): Promise<Set<string>> =>
  idsMatching(issueIds, 'development[commits].all > 0');

/** Work items with any production deployment on record, up to a small limit. */
export async function findAnyDeployed(limit = 50): Promise<string[]> {
  const found = await searchIssues(`${PRODUCTION} ORDER BY updated DESC`, { as: 'app', limit });
  return found.map((issue) => issue.id);
}
