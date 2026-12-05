/**
 * The record reader: incidents, work items and links, read as the app.
 * A background read never shows anything to anyone; it only updates Sore Spot's own records.
 */
import { isDeclined } from '../../core/records';
import type { World } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import { nowIso } from '../store/db';
import type { WorkItemRow } from '../store/rows';
import type { As } from './client';
import type { IssueFacts } from './issueFacts';
import { readIssue } from './issues';

export const readRecord = (
  idOrKey: string,
  settings: EffectiveSettings,
  as: As = 'app',
): Promise<IssueFacts | undefined> =>
  readIssue(idOrKey, {
    as,
    siteFields: {
      affectedServices: settings.site.affectedServicesField,
      majorIncident: settings.site.majorIncidentField,
    },
  });

/** Reads several records side by side. Records the reader cannot see are left out. */
export async function readRecords(
  ids: readonly string[],
  settings: EffectiveSettings,
): Promise<IssueFacts[]> {
  const records = await Promise.all(ids.map((id) => readRecord(id, settings)));
  return records.filter((record): record is IssueFacts => record !== undefined);
}

/** Sore Spot's cached copy of a work item, as Jira shows it now. */
export function toWorkItemRow(
  issue: IssueFacts,
  settings: EffectiveSettings,
  world: World,
): WorkItemRow {
  const done = issue.statusCategory === 'done';
  return {
    id: issue.id,
    itemKey: issue.key,
    title: issue.title,
    projectKey: issue.projectKey,
    issueType: issue.issueType,
    statusName: issue.statusName,
    statusCategory: issue.statusCategory,
    declined: isDeclined(issue, settings.declinedNames),
    priorityName: issue.priorityName,
    assigneeAccountId: issue.assignee?.accountId,
    assigneeName: issue.assignee?.name,
    createdAt: issue.createdAt,
    doneAt: done ? (issue.resolvedAt ?? nowIso()) : undefined,
    world,
    refreshedAt: nowIso(),
  };
}
