/**
 * Change records: the "[System] Change" work items Jira Service Management keeps for each
 * Bitbucket Pipelines deployment, linked to the work they deployed through "Deployments".
 * Two bounded searches at most: the links of the work items, then the change records they
 * name. Read as the app in the background and as the person on a screen, like every read.
 */
import { route } from '@forge/api';
import type { ChangeRecordFact } from '../../core/changeRecords';
import { isDeploymentsLink, parseDeploymentChange } from '../../core/changeRecords';
import type { As } from './client';
import { jiraGet, jiraPost } from './client';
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
  'creator',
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
 * A change record a person typed in, rather than one an integration created, heals nothing on
 * its own: core/changeRecords.ts reads it as "unclear", and its owner confirms the fix is live.
 */
export function isServiceChangeRecord(issue: Json): boolean {
  const fields = asJson(issue.fields);
  const workType = String(asJson(fields.issuetype).name ?? '');
  const projectType = String(asJson(fields.project).projectTypeKey ?? '');
  return /\bchange\b/i.test(workType) && projectType === 'service_desk';
}

const nameOf = (value: unknown): string | undefined => {
  const name = asJson(value).name;
  return typeof name === 'string' && name.trim() ? name.trim() : undefined;
};

/**
 * Who created the change, from Jira's `creator.accountType`: "app" is an integration, such as
 * the deployments integration that opens a change for a gated deployment; "atlassian" and
 * "customer" are people. Anything else, or no creator, says nothing.
 */
function madeByOf(creator: unknown): ChangeRecordFact['madeBy'] {
  const type = asJson(creator).accountType;
  if (type === 'app') return 'app';
  if (type === 'atlassian' || type === 'customer') return 'person';
  return undefined;
}

function toChangeRecord(issue: Json): ChangeRecordFact {
  const fields = asJson(issue.fields);
  const summary = toIssueSummary(issue);
  const resolution = nameOf(fields.resolution);
  return {
    id: summary.id,
    key: summary.key,
    summary: summary.title,
    description: descriptionText(fields.description),
    statusCategory: summary.statusCategory,
    resolved: fields.resolution !== null && fields.resolution !== undefined,
    ...(resolution ? { resolution } : {}),
    ...(nameOf(fields.status) ? { status: nameOf(fields.status) } : {}),
    resolvedAt: isoOrUndefined(fields.resolutiondate),
    ...(madeByOf(fields.creator) ? { madeBy: madeByOf(fields.creator) } : {}),
  };
}

/** The fields a change is read by: its summary and description name its repository, its links its work. */
const BINDING_FIELDS = new Set(['summary', 'description', 'link', 'issuelinks']);
/** Pages of history read at most; a longer history is not read whole, so it says nothing. */
const HISTORY_PAGES = 5;
const HISTORY_PAGE = 100;

/** A history entry in which an account that is not an app changed what binds the change. */
function isPersonEdit(raw: unknown): boolean {
  const history = asJson(raw);
  if (asJson(history.author).accountType === 'app') return false;
  return asList(history.items).some((item) => {
    const { field, fieldId } = asJson(item);
    return [field, fieldId].some(
      (name) => typeof name === 'string' && BINDING_FIELDS.has(name.toLowerCase()),
    );
  });
}

/**
 * Whether a person edited the change after it was made, from its changelog: true or false when
 * the whole history was read, undefined when it could not be (then it cannot heal on its own).
 */
async function editedByPerson(id: string, as: As): Promise<boolean | undefined> {
  try {
    for (let page = 0; page < HISTORY_PAGES; page += 1) {
      const startAt = page * HISTORY_PAGE;
      const read = asJson(
        await jiraGet(
          as,
          route`/rest/api/3/issue/${id}/changelog?startAt=${startAt}&maxResults=${HISTORY_PAGE}`,
        ),
      );
      const values = asList(read.values);
      if (values.some(isPersonEdit)) return true;
      if (read.isLast === true || values.length === 0)
        return read.isLast === true ? false : undefined;
    }
    return undefined;
  } catch (error) {
    console.warn('change history unread', error instanceof Error ? error.message : error);
    return undefined;
  }
}

/** Only an app-made change to production can heal; only its history is asked for. */
const historyWanted = (fact: ChangeRecordFact): boolean =>
  fact.madeBy === 'app' &&
  parseDeploymentChange(fact.summary, fact.description)?.environmentKind === 'production';

async function withHistory(fact: ChangeRecordFact, as: As): Promise<ChangeRecordFact> {
  if (!historyWanted(fact)) return fact;
  const edited = await editedByPerson(fact.id, as);
  return edited === undefined ? fact : { ...fact, editedByPerson: edited };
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
  const facts = (await searchByIds(changeIds, as))
    .filter(isServiceChangeRecord)
    .map(toChangeRecord);
  const changes = new Map<string, ChangeRecordFact>();
  for (const fact of facts) changes.set(fact.id, await withHistory(fact, as));
  const result = new Map<string, ChangeRecordFact[]>();
  for (const [workItemId, ids] of linksOf) {
    const found = ids.flatMap((id) => changes.get(id) ?? []);
    if (found.length > 0) result.set(workItemId, found);
  }
  return result;
}
