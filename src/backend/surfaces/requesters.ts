/** Who is behind a call: always read from the platform, never from what the call says. */
import { route } from '@forge/api';
import type { As } from '../jira/client';
import { jiraGet } from '../jira/client';
import type { Requester } from '../requester';
import { UserError } from '../services/workItems';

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
 * or a portal customer), and dropped too when Jira cannot be asked. The client's word alone
 * never stands for a person.
 */
export async function knownPerson(accountId: string | undefined): Promise<Requester> {
  if (!accountId) return {};
  try {
    const user = await jiraGet<JiraUser>('app', route`/rest/api/3/user?accountId=${accountId}`);
    const human = user.accountType === undefined || user.accountType === 'atlassian';
    if (user.accountId !== accountId || user.active === false || !human) return {};
    if (user.displayName) names.set(accountId, user.displayName);
    return { accountId, name: user.displayName };
  } catch {
    return {};
  }
}

/** Jira's own word that this account can see this work item. Any doubt means no. */
async function canBrowse(accountId: string, workItemKey: string): Promise<boolean> {
  try {
    const users = await jiraGet<JiraUser[]>(
      'app',
      route`/rest/api/3/user/viewissue/search?issueKey=${workItemKey}&accountId=${accountId}&maxResults=1`,
    );
    return Array.isArray(users) && users.some((user) => user.accountId === accountId);
  } catch {
    return false;
  }
}

/** Why an answer from a code host was not recorded, and where it can be given instead. */
export const notVouchedLine = (workItemKey: string): string =>
  `Sore Spot could not confirm in Jira who is answering, or that they can see ${workItemKey}, so the answer was not recorded. Answer in Jira, on the Sore Spot panel of ${workItemKey}.`;

/**
 * The person an answer from a code host is recorded for: an account Jira confirms is an active
 * person who can browse the work item. Otherwise the answer is refused, never recorded unnamed
 * or for whoever the body says. It is that person's own answer, never a confirmation of
 * someone else's: a confirmation is given only on a Jira screen.
 */
export async function answeringPerson(
  accountId: string | undefined,
  workItemKey: string,
): Promise<Requester & { accountId: string }> {
  const person = await knownPerson(accountId);
  if (person.accountId && (await canBrowse(person.accountId, workItemKey)))
    return { ...person, accountId: person.accountId };
  throw new UserError(notVouchedLine(workItemKey));
}
