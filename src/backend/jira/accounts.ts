/**
 * Which kind of account is this? Jira tells an agent apart from a person by its account
 * type (constraint C22): an app account whose app type is "agent".
 */
import { route } from '@forge/api';
import { jiraGet } from './client';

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
