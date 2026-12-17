/**
 * The pulse's deployment search, against a Jira that answers each JQL clause the way Jira
 * does: any one of a work item's deployments may satisfy it. A hit is confirmed per work item
 * before it heals or reopens anything.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Deployment = { environment: string; state: string };

const jira = vi.hoisted(() => ({
  deployments: new Map<string, Array<{ environment: string; state: string }>>(),
  searches: [] as string[],
}));

/** Reads `issue in (...) AND <condition>`, each clause true when any deployment matches it. */
function matches(records: readonly Deployment[], condition: string): boolean {
  const script = condition
    .replace(/deploymentEnvironmentType ~ "([a-z_]+)"/g, 'env("$1")')
    .replace(/deploymentState ~ "([a-z_]+)"/g, 'state("$1")')
    .replace(/\bAND\b/g, '&&')
    .replace(/\bOR\b/g, '||')
    .replace(/\bNOT\b/g, '!');
  const env = (name: string) => records.some((record) => record.environment === name);
  const state = (name: string) => records.some((record) => record.state === name);
  return new Function('env', 'state', `return (${script});`)(env, state) as boolean;
}

vi.mock('@forge/api', () => ({ route: () => ({}) }));
vi.mock('../../src/backend/jira/client', () => ({ jiraPost: async () => ({}) }));
vi.mock('../../src/backend/jira/issues', () => ({
  searchIssues: async (jql: string) => {
    jira.searches.push(jql);
    const found = /^issue in \(([^)]*)\) AND (.*)$/.exec(jql);
    if (!found) throw new Error(`unexpected JQL: ${jql}`);
    const ids = (found[1] ?? '').split(', ');
    return ids
      .filter((id) => matches(jira.deployments.get(id) ?? [], found[2] ?? 'false'))
      .map((id) => ({ id }));
  },
}));

const { findDeployed, findRolledBack, isSearchWithheld } =
  await import('../../src/backend/jira/deployments');

const production = (state: string): Deployment => ({ environment: 'production', state });
const staging = (state: string): Deployment => ({ environment: 'staging', state });

beforeEach(() => {
  jira.deployments = new Map();
  jira.searches = [];
});

describe('findDeployed', () => {
  it('does not take a staging success and a production failure for a production deployment', async () => {
    jira.deployments.set('1', [staging('successful'), production('failed')]);
    expect([...(await findDeployed(['1']))]).toEqual([]);
  });

  it('takes a production deployment that succeeded', async () => {
    jira.deployments.set('1', [production('successful')]);
    jira.deployments.set('2', [staging('successful'), production('successful')]);
    jira.deployments.set('3', [production('failed'), production('successful')]);
    expect([...(await findDeployed(['1', '2', '3']))].sort()).toEqual(['1', '2', '3']);
  });

  it('asks nothing more when the search finds no candidate', async () => {
    expect([...(await findDeployed(['1', '2']))]).toEqual([]);
    expect(jira.searches).toHaveLength(1);
  });
});

describe('findRolledBack', () => {
  it('does not take a staging rollback beside a production success for a rollback', async () => {
    jira.deployments.set('1', [staging('rolled_back'), production('successful')]);
    expect([...(await findRolledBack(['1']))]).toEqual([]);
  });

  it('takes a production deployment that was rolled back', async () => {
    jira.deployments.set('1', [production('rolled_back')]);
    expect([...(await findRolledBack(['1']))]).toEqual(['1']);
  });
});

describe('isSearchWithheld', () => {
  it('a mixed history the search cannot decide is withheld', async () => {
    jira.deployments.set('1', [staging('successful'), production('failed')]);
    expect(await isSearchWithheld('1')).toBe(true);
  });

  it('a clear production success, or no production deployment, is not', async () => {
    jira.deployments.set('1', [production('successful')]);
    jira.deployments.set('2', [staging('successful')]);
    expect(await isSearchWithheld('1')).toBe(false);
    expect(await isSearchWithheld('2')).toBe(false);
  });
});
