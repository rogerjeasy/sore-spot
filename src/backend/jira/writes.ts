/**
 * The few changes Sore Spot makes in Jira, as plain operations. Only the writer and the
 * jobs it runs call these, always as the app (architecture, section 4.6).
 */
import { route } from '@forge/api';
import type { StatusCategory } from '../../shared/domain';
import { perInstallation } from '../installation';
import { jiraDelete, jiraGet, jiraPost, jiraPut, orUndefined } from './client';

/** The property that lets the panel appear. It is a signal, never a decision. */
export const MARK_PROPERTY = 'sore-spot';

const paragraph = (text: string): unknown => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

/** The first line, addressed to one account: Jira notifies whoever is mentioned. */
const addressed = (accountId: string, text: string): unknown => ({
  type: 'paragraph',
  content: [
    { type: 'mention', attrs: { id: accountId } },
    { type: 'text', text: ` ${text}` },
  ],
});

/** A comment in Atlassian's document format, one paragraph per line. */
export const toDocument = (lines: readonly string[], mention?: string): unknown => {
  const [first, ...rest] = lines.filter((line) => line.length > 0);
  if (first === undefined) return { type: 'doc', version: 1, content: [] };
  const head = mention ? addressed(mention, first) : paragraph(first);
  return { type: 'doc', version: 1, content: [head, ...rest.map(paragraph)] };
};

export const addComment = (
  issueId: string,
  lines: readonly string[],
  mention?: string,
): Promise<unknown> =>
  jiraPost('app', route`/rest/api/3/issue/${issueId}/comment`, {
    body: toDocument(lines, mention),
  });

export const setMark = (issueId: string, roles: readonly string[]): Promise<unknown> =>
  jiraPut('app', route`/rest/api/3/issue/${issueId}/properties/${MARK_PROPERTY}`, {
    marked: roles.length > 0,
    roles,
  });

interface LinkType {
  name: string;
  inward: string;
}

/** Each site names its link types its own way. */
const blockingLinkType = perInstallation<string>();

/** Jira's own "is blocked by" link, whatever a site has named its type. */
async function findBlockingLinkType(): Promise<string> {
  const known = blockingLinkType.get();
  if (known) return known;
  const response = await jiraGet<{ issueLinkTypes?: LinkType[] }>(
    'app',
    route`/rest/api/3/issueLinkType`,
  );
  const types = response.issueLinkTypes ?? [];
  const blocking = types.find((type) => /blocked by/i.test(type.inward));
  const name = blocking?.name ?? 'Blocks';
  blockingLinkType.set(name);
  return name;
}

export interface LinkRequest {
  /** The work item that waits. */
  blockedId: string;
  /** The follow-up it waits for. */
  blockerId: string;
}

/** Makes the wait visible in Jira's own screens, without Sore Spot. */
export async function linkBlockedBy({ blockedId, blockerId }: LinkRequest): Promise<void> {
  await jiraPost('app', route`/rest/api/3/issueLink`, {
    type: { name: await findBlockingLinkType() },
    inwardIssue: { id: blockerId },
    outwardIssue: { id: blockedId },
  });
}

interface IssueLinks {
  fields?: { issuelinks?: Array<{ id: string; inwardIssue?: { id: string }; type?: LinkType }> };
}

export async function unlinkBlockedBy({ blockedId, blockerId }: LinkRequest): Promise<void> {
  const issue = await jiraGet<IssueLinks>(
    'app',
    route`/rest/api/3/issue/${blockedId}?fields=issuelinks`,
  );
  const links = issue.fields?.issuelinks ?? [];
  const waitingLinks = links.filter(
    (link) => link.inwardIssue?.id === blockerId && /blocked by/i.test(link.type?.inward ?? ''),
  );
  for (const link of waitingLinks) await jiraDelete('app', route`/rest/api/3/issueLink/${link.id}`);
}

export interface NewIssue {
  projectId: string;
  issueTypeId: string;
  title: string;
  description?: string;
  labels?: string[];
  components?: string[];
  priorityName?: string;
  assigneeAccountId?: string;
}

export interface CreatedIssue {
  id: string;
  key: string;
}

export function toIssueFields(issue: NewIssue): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    project: { id: issue.projectId },
    issuetype: { id: issue.issueTypeId },
    summary: issue.title,
  };
  if (issue.description) fields.description = toDocument(issue.description.split('\n'));
  if (issue.labels?.length) fields.labels = issue.labels;
  if (issue.components?.length) fields.components = issue.components.map((name) => ({ name }));
  if (issue.priorityName) fields.priority = { name: issue.priorityName };
  if (issue.assigneeAccountId) fields.assignee = { accountId: issue.assigneeAccountId };
  return fields;
}

export const createIssue = (issue: NewIssue): Promise<CreatedIssue> =>
  jiraPost<CreatedIssue>('app', route`/rest/api/3/issue`, { fields: toIssueFields(issue) });

export const deleteIssue = (issueId: string): Promise<void | undefined> =>
  orUndefined(() => jiraDelete('app', route`/rest/api/3/issue/${issueId}?deleteSubtasks=true`));

/** Links two work items with Jira's plain "relates to" link, as a person would. */
export const linkRelated = (fromId: string, toId: string): Promise<unknown> =>
  jiraPost('app', route`/rest/api/3/issueLink`, {
    type: { name: 'Relates' },
    inwardIssue: { id: fromId },
    outwardIssue: { id: toId },
  });

interface Transition {
  id: string;
  to?: { statusCategory?: { key?: string } };
}

const CATEGORY_KEY: Record<StatusCategory, string> = {
  todo: 'new',
  in_progress: 'indeterminate',
  done: 'done',
};

/** Moves a work item to a status of the given category. Returns false when no such move exists. */
export async function moveToCategory(issueId: string, category: StatusCategory): Promise<boolean> {
  const path = route`/rest/api/3/issue/${issueId}/transitions`;
  const response = await jiraGet<{ transitions?: Transition[] }>('app', path);
  const wanted = (response.transitions ?? []).find(
    (transition) => transition.to?.statusCategory?.key === CATEGORY_KEY[category],
  );
  if (!wanted) return false;
  await jiraPost('app', path, { transition: { id: wanted.id } });
  return true;
}

/**
 * Sets a done work item's resolution, for a sample follow-up closed without being done.
 * The resolution is rarely on an edit screen, so the app overrides screen security.
 */
export const setResolution = (issueId: string, name: string): Promise<unknown> =>
  jiraPut('app', route`/rest/api/3/issue/${issueId}?overrideScreenSecurity=true`, {
    fields: { resolution: { name } },
  });

/**
 * An email from Jira about one work item, to its assignee and watchers. Jira holds the
 * addresses and the people's own notification rules; Sore Spot never sees either.
 */
export const notifyAboutIssue = (
  issueId: string,
  subject: string,
  lines: readonly string[],
): Promise<unknown> =>
  jiraPost('app', route`/rest/api/3/issue/${issueId}/notify`, {
    subject,
    textBody: lines.join('\n\n'),
    to: { assignee: true, watchers: true, reporter: false, voters: false },
  });

/** Writes a number field that only the app may write. Null empties it. */
export const setAppField = (
  fieldId: string,
  issueId: string,
  value: number | null,
): Promise<unknown> =>
  jiraPut('app', route`/rest/api/3/app/field/${fieldId}/value?generateChangelog=false`, {
    updates: [{ issueIds: [Number(issueId)], value }],
  });
