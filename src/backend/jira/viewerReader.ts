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

/** Where a permission is asked: on one work item, in one project, or on the site. */
type Scope = { issueId?: string; projectId?: string };

function permissionsPath(permissions: string, scope: Scope) {
  if (scope.issueId)
    return route`/rest/api/3/mypermissions?issueId=${scope.issueId}&permissions=${permissions}`;
  if (scope.projectId)
    return route`/rest/api/3/mypermissions?projectId=${scope.projectId}&permissions=${permissions}`;
  return route`/rest/api/3/mypermissions?permissions=${permissions}`;
}

async function myPermissions(names: readonly string[], scope: Scope = {}): Promise<Set<string>> {
  const path = permissionsPath(names.join(','), scope);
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
    return (await myPermissions(['EDIT_ISSUES'], { issueId })).has('EDIT_ISSUES');
  } catch {
    return false;
  }
}

/** Whoever may comment on a work item may have Sore Spot comment there on their behalf. */
export async function canComment(issueId: string): Promise<boolean> {
  try {
    return (await myPermissions(['ADD_COMMENTS'], { issueId })).has('ADD_COMMENTS');
  } catch {
    return false;
  }
}

/** The app writes as itself, so a write on a person's behalf first asks Jira about them. */
export async function canCreateIn(projectId: string): Promise<boolean> {
  try {
    return (await myPermissions(['CREATE_ISSUES'], { projectId })).has('CREATE_ISSUES');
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
