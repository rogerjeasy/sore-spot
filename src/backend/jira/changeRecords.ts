/**
 * Change records: the "[System] Change" work items Jira Service Management keeps for each
 * Bitbucket Pipelines deployment, linked to the work they deployed through "Deployments".
 * Two bounded searches at most: the links of the work items, then the change records they
 * name. Read as the app in the background and as the person on a screen, like every read.
 */
import { route } from '@forge/api';
import type { ChangeRecordFact } from '../../core/changeRecords';
import { isDeploymentsLink } from '../../core/changeRecords';
import type { As } from './client';
import { jiraPost } from './client';
import { toIssueSummary } from './issueFacts';
import { adfToText } from './incidentText';

const FIELDS = [
  'issuelinks',
  'status',
  'summary',
  'description',
  'issuetype',
  'resolution',
  'resolutiondate',
  'project',
];
/** One search page: a sore spot's fix and follow-ups, or the change records they name. */
const MAX_IDS = 100;
const ID = /^\d{1,18}$/;

type Json = Record<string, unknown>;
const asJson = (value: unknown): Json =>
  value && typeof value === 'object' ? (value as Json) : {};
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Asks in batches of MAX_IDS, so a long list is read whole and never cut short. */
async function searchByIds(ids: readonly string[], as: As): Promise<Json[]> {
  const wanted = [...new Set(ids)].filter((id) => ID.test(id));
  const found: Json[] = [];
  for (let start = 0; start < wanted.length; start += MAX_IDS) {
    const batch = wanted.slice(start, start + MAX_IDS);
    const page = await jiraPost<{ issues?: unknown[] }>(as, route`/rest/api/3/search/jql`, {
      jql: `issue in (${batch.join(', ')})`,
      fields: FIELDS,
      maxResults: batch.length,
    });
    found.push(...asList(page.issues).map(asJson));
  }
  return found;
}

/** The work items this one is linked to through "Deployments", in either direction. */
function deploymentLinks(issue: Json): string[] {
  return asList(asJson(issue.fields).issuelinks).flatMap((raw) => {
    const link = asJson(raw);
    if (!isDeploymentsLink(String(asJson(link.type).name ?? ''))) return [];
    const other = asJson(link.inwardIssue ?? link.outwardIssue);
    return typeof other.id === 'string' ? [other.id] : [];
  });
}

const descriptionText = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value;
  const text = adfToText(value as Parameters<typeof adfToText>[0]).trim();
  return text || undefined;
};

const isoOrUndefined = (value: unknown): string | undefined => {
  const time = typeof value === 'string' ? new Date(value) : undefined;
  return time && !Number.isNaN(time.getTime()) ? time.toISOString() : undefined;
};

/**
 * Only a real change record counts: a change work type in a Jira Service Management project.
 * Anyone may link an ordinary work item through "Deployments"; that must not heal anything.
 * A change record made by hand in a service project is trusted like an owner's confirmation:
 * the person needs the service project's permission, and the history names the record.
 */
export function isServiceChangeRecord(issue: Json): boolean {
  const fields = asJson(issue.fields);
  const workType = String(asJson(fields.issuetype).name ?? '');
  const projectType = String(asJson(fields.project).projectTypeKey ?? '');
  return /\bchange\b/i.test(workType) && projectType === 'service_desk';
}

function toChangeRecord(issue: Json): ChangeRecordFact {
  const fields = asJson(issue.fields);
  const summary = toIssueSummary(issue);
  return {
    id: summary.id,
    key: summary.key,
    summary: summary.title,
    description: descriptionText(fields.description),
    statusCategory: summary.statusCategory,
    resolved: fields.resolution !== null && fields.resolution !== undefined,
    resolvedAt: isoOrUndefined(fields.resolutiondate),
  };
}

/**
 * The change records each work item is linked to through "Deployments". A work item with none,
 * or one the reader may not see, is left out. Records the reader may not see are left out too.
 */
export async function readChangeRecords(
  workItemIds: readonly string[],
  as: As,
): Promise<Map<string, ChangeRecordFact[]>> {
  const linksOf = new Map(
    (await searchByIds(workItemIds, as)).map((issue) => [String(issue.id), deploymentLinks(issue)]),
  );
  const changeIds = [...new Set([...linksOf.values()].flat())];
  if (changeIds.length === 0) return new Map();
  const changes = new Map(
    (await searchByIds(changeIds, as))
      .filter(isServiceChangeRecord)
      .map((issue) => [String(issue.id), toChangeRecord(issue)]),
  );
  const result = new Map<string, ChangeRecordFact[]>();
  for (const [workItemId, ids] of linksOf) {
    const found = ids.flatMap((id) => changes.get(id) ?? []);
    if (found.length > 0) result.set(workItemId, found);
  }
  return result;
}
