/** Reads of Jira work items: one by id or key, or many by search. */
import { route } from '@forge/api';
import type { As } from './client';
import { jiraGet, jiraPost, orUndefined } from './client';
import type { IssueFacts, SiteFieldIds } from './issueFacts';
import { ISSUE_FIELDS, toIssueFacts } from './issueFacts';

/** The site's own fields are asked for only where the site has them. */
const fieldList = (siteFields: SiteFieldIds = {}): string[] => [
  ...ISSUE_FIELDS,
  ...[siteFields.affectedServices, siteFields.majorIncident].filter(
    (id): id is string => id !== undefined,
  ),
];

export interface ReadOptions {
  as: As;
  siteFields?: SiteFieldIds;
}

/** Reads one work item. Undefined when it does not exist or the reader may not see it. */
export async function readIssue(
  idOrKey: string,
  options: ReadOptions,
): Promise<IssueFacts | undefined> {
  const fields = fieldList(options.siteFields).join(',');
  const raw = await orUndefined(() =>
    jiraGet<unknown>(options.as, route`/rest/api/3/issue/${idOrKey}?fields=${fields}`),
  );
  return raw === undefined ? undefined : toIssueFacts(raw, options.siteFields);
}

interface SearchPage {
  issues?: unknown[];
  nextPageToken?: string;
  isLast?: boolean;
}

export interface SearchOptions extends ReadOptions {
  /** Stop after this many work items, however many match. */
  limit: number;
}

const PAGE_SIZE = 50;

/** Searches Jira, page by page, up to a limit. The query must be bounded. */
export async function searchIssues(jql: string, options: SearchOptions): Promise<IssueFacts[]> {
  const found: IssueFacts[] = [];
  let nextPageToken: string | undefined;
  do {
    const page = await jiraPost<SearchPage>(options.as, route`/rest/api/3/search/jql`, {
      jql,
      fields: fieldList(options.siteFields),
      maxResults: Math.min(PAGE_SIZE, options.limit - found.length),
      nextPageToken,
    });
    const issues = page.issues ?? [];
    found.push(...issues.map((raw) => toIssueFacts(raw, options.siteFields)));
    nextPageToken = page.isLast || issues.length === 0 ? undefined : page.nextPageToken;
  } while (nextPageToken && found.length < options.limit);
  return found;
}

/** Counts matches without reading them, up to a small ceiling. */
export async function countIssues(jql: string, as: As, ceiling = 100): Promise<number> {
  const page = await jiraPost<SearchPage>(as, route`/rest/api/3/search/jql`, {
    jql,
    fields: ['summary'],
    maxResults: ceiling,
  });
  return page.issues?.length ?? 0;
}

/** True when the search finds at least one work item. A failed search is "cannot tell". */
export async function anyIssue(jql: string, as: As): Promise<boolean | undefined> {
  try {
    return (await countIssues(jql, as, 1)) > 0;
  } catch {
    return undefined;
  }
}

/** Quotes a value for use inside a JQL string. */
export const jqlText = (value: string): string => `"${value.replace(/["\\]/g, '\\$&')}"`;
export const jqlList = (values: readonly string[]): string => values.map(jqlText).join(', ');
