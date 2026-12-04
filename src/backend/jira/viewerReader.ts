/**
 * The viewer reader: questions answered by reading Jira as the person who is looking.
 * Sore Spot adds no permission scheme of its own; it reuses Jira's (decision D13).
 */
import { route } from '@forge/api';
import type { IncidentAccess } from '../../core/audience';
import { JiraError, jiraGet } from './client';

interface PermissionsResponse {
  permissions?: Record<string, { havePermission?: boolean }>;
}

async function myPermissions(names: readonly string[], issueId?: string): Promise<Set<string>> {
  const permissions = names.join(',');
  const path = issueId
    ? route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=${permissions}`
    : route`/rest/api/3/mypermissions?permissions=${permissions}`;
  const response = await jiraGet<PermissionsResponse>('user', path);
  const granted = Object.entries(response.permissions ?? {})
    .filter(([, permission]) => permission.havePermission === true)
    .map(([name]) => name);
  return new Set(granted);
}

/**
 * "Can this person read the incident?" The rule fails closed: any doubt is "unknown",
 * and the audience rule turns "unknown" into the restricted card.
 */
export async function incidentAccess(incidentId: string): Promise<IncidentAccess> {
  try {
    await jiraGet<unknown>('user', route`/rest/api/3/issue/${incidentId}?fields=summary`);
    return 'can_read';
  } catch (error) {
    const refused = error instanceof JiraError && (error.notFound || error.forbidden);
    return refused ? 'cannot_read' : 'unknown';
  }
}

/** Whoever may edit a work item may decide about it. Any failure means no. */
export async function canEdit(issueId: string): Promise<boolean> {
  try {
    return (await myPermissions(['EDIT_ISSUES'], issueId)).has('EDIT_ISSUES');
  } catch {
    return false;
  }
}

export async function isJiraAdmin(): Promise<boolean> {
  try {
    return (await myPermissions(['ADMINISTER'])).has('ADMINISTER');
  } catch {
    return false;
  }
}
