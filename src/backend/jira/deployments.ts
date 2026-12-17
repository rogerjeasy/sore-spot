/**
 * Deployment records and deployment evidence.
 *
 * Jira tells an app nothing when a deployment succeeds, so evidence E1 is read by search.
 * The test pipeline writes one record into Jira's own deployment records, where a team's
 * real pipeline will write once it is connected (architecture, section 7.4). A pipeline that
 * reports through the bridge is written there too, under its own name and with its run's link.
 */
import { route } from '@forge/api';
import type { SearchFacts, SearchVerdict } from '../../core/deploymentSearch';
import { isWithheld, searchVerdict } from '../../core/deploymentSearch';
import type { DeploymentState } from '../../shared/domain';
import { jiraPost } from './client';
import { searchIssues } from './issues';

export const TEST_PIPELINE = {
  id: 'sore-spot-test-pipeline',
  name: 'Sore Spot test pipeline (recorded by hand)',
  environmentId: 'production',
  environmentName: 'Production',
} as const;

/** A run of a real pipeline that reported its deployment through the bridge. */
export interface ReportedRun {
  /** "GitHub Actions" */
  provider: string;
  /** "acme/app workflow Deploy": the pipeline, as Jira lists it. */
  pipeline: string;
  /** "Reported by GitHub Actions, acme/app workflow Deploy run 42" */
  line: string;
  link?: string;
  environment: string;
}

export interface DeploymentRecord {
  issueId: string;
  issueKey: string;
  state: DeploymentState;
  /** The same number for a deployment and its later rollback. */
  sequence: number;
  recordedBy: string;
  siteUrl: string;
  /** Present when a pipeline reported it; absent when a person recorded it by hand. */
  reported?: ReportedRun;
}

interface BulkResponse {
  acceptedDeployments?: unknown[];
  rejectedDeployments?: Array<{ errors?: Array<{ message?: string }> }>;
}

const cut = (text: string, max = 255): string => text.slice(0, max);

/** "prod-eu": an environment's id, the same for every run that names it. */
const environmentId = (name: string): string =>
  cut(name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-'), 100) || 'production';

/** What Jira shows of the record: who made it, and where to look. */
function describe(record: DeploymentRecord, verb: string, issueUrl: string) {
  const run = record.reported;
  if (!run) {
    return {
      displayName: `${verb} of ${record.issueKey}, recorded by hand`,
      url: issueUrl,
      description: `${verb} recorded by hand by ${record.recordedBy}, through the Sore Spot test pipeline. No pipeline ran.`,
      pipeline: { id: TEST_PIPELINE.id, displayName: TEST_PIPELINE.name, url: issueUrl },
      environment: { id: TEST_PIPELINE.environmentId, displayName: TEST_PIPELINE.environmentName },
    };
  }
  const url = run.link ?? issueUrl;
  return {
    displayName: cut(`${verb} of ${record.issueKey}, reported by ${run.provider}`),
    url,
    description: cut(`${run.line}. Sent through Sore Spot's paired bridge.`),
    pipeline: { id: cut(`sore-spot-bridge:${run.pipeline}`), displayName: cut(run.pipeline), url },
    environment: { id: environmentId(run.environment), displayName: cut(run.environment) },
  };
}

export function toPayload(record: DeploymentRecord): unknown {
  const issueUrl = `${record.siteUrl}/browse/${record.issueKey}`;
  const verb = record.state === 'successful' ? 'Deployment' : 'Rollback';
  const { environment, ...shown } = describe(record, verb, issueUrl);
  return {
    deploymentSequenceNumber: record.sequence,
    updateSequenceNumber: Date.now(),
    associations: [{ associationType: 'issueIdOrKeys', values: [record.issueKey] }],
    ...shown,
    lastUpdated: new Date().toISOString(),
    state: record.state,
    // Only a production deployment is ever written: nothing else heals.
    environment: { ...environment, type: 'production' },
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

const environment = (type: string): string => `deploymentEnvironmentType ~ "${type}"`;
const state = (name: string): string => `deploymentState ~ "${name}"`;
const noneOf = (clauses: readonly string[]): string => `NOT (${clauses.join(' OR ')})`;

const PRODUCTION = environment('production');
/** Jira's other environment types and deployment states. */
const OTHER_ENVIRONMENTS = ['staging', 'testing', 'development', 'unmapped'].map(environment);
const OTHER_STATES = ['failed', 'rolled_back', 'in_progress', 'pending', 'cancelled', 'unknown'];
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

/**
 * Each clause of Jira's search may be met by a different deployment, so a hit is a candidate.
 * Each candidate's records are then asked clause by clause, and src/core/deploymentSearch.ts
 * keeps only the work items whose records give that verdict in any order.
 */
async function factsOf(ids: readonly string[]): Promise<(id: string) => SearchFacts> {
  const [successful, rolledBack, onlyProduction, onlySuccessful] = await Promise.all([
    idsMatching(ids, state('successful')),
    idsMatching(ids, state('rolled_back')),
    idsMatching(ids, noneOf(OTHER_ENVIRONMENTS)),
    idsMatching(ids, noneOf(OTHER_STATES.map(state))),
  ]);
  return (id) => ({
    production: true,
    successful: successful.has(id),
    rolledBack: rolledBack.has(id),
    onlyProduction: onlyProduction.has(id),
    onlySuccessful: onlySuccessful.has(id),
  });
}

async function confirmed(candidates: Set<string>, wanted: SearchVerdict): Promise<Set<string>> {
  if (candidates.size === 0) return candidates;
  const ids = [...candidates];
  const facts = await factsOf(ids);
  return new Set(ids.filter((id) => searchVerdict(facts(id)) === wanted));
}

/** Evidence E1: which of these follow-ups have a successful deployment to production? */
export const findDeployed = async (issueIds: readonly string[]): Promise<Set<string>> =>
  confirmed(await idsMatching(issueIds, `${PRODUCTION} AND ${state('successful')}`), 'successful');

/** Which of these follow-ups had their production deployment rolled back? */
export const findRolledBack = async (issueIds: readonly string[]): Promise<Set<string>> =>
  confirmed(
    await idsMatching(issueIds, `${PRODUCTION} AND ${state('rolled_back')}`),
    'rolled_back',
  );

/**
 * What Jira's search says of this work item, when it finds a deployment to production and one
 * that succeeded but cannot tell that production's succeeded, so no verdict is given. Undefined
 * otherwise. The facts go with it: a rollback on record must not be confirmed over.
 */
export async function searchWithheldFacts(issueId: string): Promise<SearchFacts | undefined> {
  const candidates = await idsMatching([issueId], `${PRODUCTION} AND ${state('successful')}`);
  if (!candidates.has(issueId)) return undefined;
  const facts = (await factsOf([issueId]))(issueId);
  return isWithheld(facts) ? facts : undefined;
}

/**
 * Which of these work items have a production deployment and a rollback on record, clause by
 * clause: maybe the same deployment, maybe not. For a follow-up confirmed live by a person, any
 * such hit takes the confirmation back: a rollback is never overlooked on a guess.
 */
export const findAnyRollback = (issueIds: readonly string[]): Promise<Set<string>> =>
  idsMatching(issueIds, `${PRODUCTION} AND ${state('rolled_back')}`);

/**
 * Which of these work items have any production deployment on record, whatever its state and
 * whatever else is on record: only one with none at all is known to be undeployed.
 */
export const findAnyProduction = (issueIds: readonly string[]): Promise<Set<string>> =>
  idsMatching(issueIds, PRODUCTION);

/** Work items with any production deployment on record, up to a small limit. */
export async function findAnyDeployed(limit = 50): Promise<string[]> {
  const found = await searchIssues(`${PRODUCTION} ORDER BY updated DESC`, { as: 'app', limit });
  return found.map((issue) => issue.id);
}
