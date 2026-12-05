/**
 * The Teamwork Graph, read as the person who is looking (constraint C5): the pull requests
 * and deployments linked to one work item. Its answer is filtered by what that person may
 * see, and missing scopes give an empty answer, never an error.
 */
import api from '@forge/api';
import type { ChainDeployment, ChainPullRequest } from '../../shared/views/chain';

const QUERY = `query soreSpot_chain($id: ID!) {
  deployments: jiraWorkItemLinkedExternalDeployments(id: $id, first: 25) {
    edges { node { __typename ... on ExternalDeployment {
      displayName state createdAt lastUpdatedAt url deploymentSequenceNumber
      environment { displayName type }
    } } }
  }
  pullRequests: jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) {
    edges { node { __typename ... on ExternalPullRequest { title displayId status url } } }
  }
}`;

type Node = Record<string, unknown>;
type Connection = { edges?: Array<{ node?: Node } | null> } | null | undefined;

const nodesOf = (connection: Connection): Node[] =>
  (connection?.edges ?? []).flatMap((edge) => (edge?.node ? [edge.node] : []));

const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
const lower = (value: unknown): string => (str(value) ?? 'unknown').toLowerCase();

function toDeployment(node: Node): ChainDeployment {
  const environment = (node.environment ?? {}) as Node;
  return {
    name: str(node.displayName) ?? 'A deployment',
    state: lower(node.state),
    environment: str(environment.displayName) ?? '',
    environmentType: lower(environment.type),
    at: str(node.lastUpdatedAt) ?? str(node.createdAt),
    url: str(node.url),
    sequence:
      typeof node.deploymentSequenceNumber === 'number' ? node.deploymentSequenceNumber : undefined,
  };
}

const toPullRequest = (node: Node): ChainPullRequest => ({
  title: str(node.title) ?? 'A pull request',
  id: str(node.displayId),
  status: lower(node.status),
  url: str(node.url),
});

export interface LinkedCode {
  pullRequests: ChainPullRequest[];
  deployments: ChainDeployment[];
}

export class GraphUnavailable extends Error {}

/** Throws GraphUnavailable when the graph cannot be asked; an empty answer is not an error. */
export async function readLinkedCode(cloudId: string, issueId: string): Promise<LinkedCode> {
  const id = `ari:cloud:jira:${cloudId}:issue/${issueId}`;
  const response = await api.asUser().requestTeamworkGraph(QUERY, { id });
  if (!response.ok) throw new GraphUnavailable(`The graph answered ${response.status}.`);
  const body = (await response.json()) as { data?: Record<string, Connection>; errors?: unknown[] };
  // The graph answers 200 with only errors when it cannot serve the query at all.
  if (!body.data && body.errors?.length) throw new GraphUnavailable('The graph returned errors.');
  const data = body.data ?? {};
  return {
    deployments: nodesOf(data.deployments)
      .filter((n) => n.__typename === 'ExternalDeployment')
      .map(toDeployment),
    pullRequests: nodesOf(data.pullRequests)
      .filter((n) => n.__typename === 'ExternalPullRequest')
      .map(toPullRequest),
  };
}
