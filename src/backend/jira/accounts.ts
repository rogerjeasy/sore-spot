/**
 * Which kind of account is this? Jira tells an agent apart from a person by its account
 * type (constraint C22): an app account whose app type is "agent".
 */
import { route } from '@forge/api';
import { jiraGet, jiraPut } from './client';

interface Account {
  accountType?: string;
  appType?: string;
}

const known = new Map<string, boolean>();

/** True only when Jira says so. Any failure reads as "not an agent". */
export async function isAgentAccount(accountId: string): Promise<boolean> {
  const cached = known.get(accountId);
  if (cached !== undefined) return cached;
  try {
    const account = await jiraGet<Account>('app', route`/rest/api/3/user?accountId=${accountId}`);
    const agent = account.accountType === 'app' && account.appType === 'agent';
    known.set(accountId, agent);
    return agent;
  } catch {
    return false;
  }
}

/** A work item's key, read as the app. */
export async function keyOfWorkItem(issueId: string): Promise<string | undefined> {
  try {
    return (
      await jiraGet<{ key?: string }>('app', route`/rest/api/3/issue/${issueId}?fields=summary`)
    ).key;
  } catch {
    return undefined;
  }
}

interface AssignableUser {
  accountId?: string;
  accountType?: string;
  displayName?: string;
}

export interface AgentAccount {
  accountId: string;
  name: string;
}

/**
 * The agents this viewer may assign the work item to. Jira decides, asked as the viewer;
 * an agent is an app account whose app type says so.
 */
export async function assignableAgents(issueKey: string): Promise<AgentAccount[]> {
  const users = await jiraGet<AssignableUser[]>(
    'user',
    route`/rest/api/3/user/assignable/search?issueKey=${issueKey}&maxResults=100`,
  );
  const apps = users.filter((user) => user.accountType === 'app' && user.accountId);
  const agents = await Promise.all(apps.map((user) => isAgentAccount(user.accountId ?? '')));
  return apps
    .filter((_, index) => agents[index])
    .map((user) => ({ accountId: user.accountId ?? '', name: user.displayName ?? 'An agent' }));
}

/** Assigns as the viewer, so Jira's own rule on who may assign applies. */
export const assignAsViewer = (issueId: string, accountId: string): Promise<unknown> =>
  jiraPut('user', route`/rest/api/3/issue/${issueId}/assignee`, { accountId });
