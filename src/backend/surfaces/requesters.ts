/** Who is behind a call: always read from the platform, never from what the call says. */
import { route } from '@forge/api';
import type { As } from '../jira/client';
import { JiraError, jiraGet } from '../jira/client';
import type { Requester } from '../requester';

const names = new Map<string, string>();

async function displayName(accountId: string, as: As): Promise<string | undefined> {
  const known = names.get(accountId);
  if (known) return known;
  try {
    const user = await jiraGet<{ displayName?: string }>(
      as,
      route`/rest/api/3/user?accountId=${accountId}`,
    );
    if (user.displayName) names.set(accountId, user.displayName);
    return user.displayName;
  } catch {
    return undefined;
  }
}

/** The person on a screen, or the person an agent works for, with a name to show. */
export async function requesterOf(
  accountId: string | undefined,
  as: As = 'app',
): Promise<Requester> {
  if (!accountId) return {};
  return { accountId, name: await displayName(accountId, as) };
}

interface JiraUser {
  accountId?: string;
  accountType?: string;
  active?: boolean;
  displayName?: string;
}

/**
 * An account id that arrived from outside a Forge context (the bridge), vouched for only by
 * the signature: dropped when Jira says it is no active person (unknown, deactivated, an app
 * or a portal customer). When Jira cannot be asked, the signed word stands, unnamed, as before.
 */
export async function knownPerson(accountId: string | undefined): Promise<Requester> {
  if (!accountId) return {};
  try {
    const user = await jiraGet<JiraUser>('app', route`/rest/api/3/user?accountId=${accountId}`);
    const human = user.accountType === undefined || user.accountType === 'atlassian';
    if (user.accountId !== accountId || user.active === false || !human) return {};
    if (user.displayName) names.set(accountId, user.displayName);
    return { accountId, name: user.displayName };
  } catch (error) {
    return error instanceof JiraError && error.notFound ? {} : { accountId };
  }
}
