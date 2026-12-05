/**
 * The stopgap after healing (architecture, section 7.6): listed as safe to remove, with an
 * offer to open the cleanup task. Sore Spot never removes anything itself. A named person
 * asks for the task, and the decision is kept with their name.
 *
 * The task is deliberately not linked to the incident: a new open work item linked to an
 * incident would be proposed as one of its follow-ups, and reopen what just healed.
 */
import { formatDate } from '../../shared/format';
import type { WorkItemRef } from '../../shared/views/card';
import type { StopgapNote } from '../../shared/views/healing';
import { findPlainIssueType, readProject } from '../jira/projects';
import { needsAccessCheck } from '../../core/audience';
import { canCreateIn, canEdit } from '../jira/viewerReader';
import { createIssue } from '../jira/writes';
import { CLEANUP_LABEL, OWN_LABEL, SAMPLE_LABEL } from '../keys';
import type { Requester } from '../requester';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import { findWorkItems, listRoles } from '../store/catalogue/workItems';
import { listDecisions, recordDecision } from '../store/ledger/decisions';
import type { SoreSpotWithState, WorkItemRow } from '../store/rows';
import { rememberCreated } from '../store/support/records';
import { isOwnDemoRecord } from './demoRecords';
import { mayRead } from './readers';
import { toRelatedIncident } from './refs';
import { UserError } from './workItems';

const OPENED = 'open_cleanup';

interface CleanupDetail {
  issueId: string;
  issueKey: string;
  title: string;
}

async function findCleanup(soreSpotId: string): Promise<WorkItemRef | undefined> {
  const opened = (await listDecisions(soreSpotId)).find((decision) => decision.kind === OPENED);
  const detail = opened?.detail as CleanupDetail | undefined;
  return detail ? { id: detail.issueId, key: detail.issueKey, title: detail.title } : undefined;
}

const hasStopgap = (
  soreSpot: SoreSpotWithState,
): soreSpot is SoreSpotWithState & {
  stopgap: string;
} => soreSpot.state === 'healed' && Boolean(soreSpot.stopgap?.trim());

/** One healed sore spot's stopgap, for a viewer who may read its story. */
export async function readStopgapNote(
  soreSpot: SoreSpotWithState,
): Promise<StopgapNote | undefined> {
  if (!hasStopgap(soreSpot) || !(await mayRead(soreSpot))) return undefined;
  const [cleanup, may] = await Promise.all([
    findCleanup(soreSpot.id),
    canEdit(soreSpot.incidentId),
  ]);
  return {
    soreSpotId: soreSpot.id,
    incident: toRelatedIncident(soreSpot),
    stopgap: soreSpot.stopgap,
    cleanup,
    canOpen: may && !cleanup,
  };
}

export async function readStopgapNotes(
  soreSpots: readonly SoreSpotWithState[],
): Promise<StopgapNote[]> {
  const notes = await Promise.all(soreSpots.filter(hasStopgap).map(readStopgapNote));
  return notes.flatMap((note) => note ?? []);
}

/** The task goes where the follow-up lives: that is where the team plans its code work. */
async function homeOf(soreSpot: SoreSpotWithState): Promise<WorkItemRow> {
  const roles = await listRoles(soreSpot.id);
  const followUpIds = roles
    .filter((role) => role.role === 'follow_up')
    .map((role) => role.workItemId);
  const [home] = await findWorkItems(followUpIds);
  if (!home)
    throw new UserError('This sore spot has no follow-up to place the cleanup task beside.');
  return home;
}

const titleOf = (soreSpot: SoreSpotWithState): string =>
  `Remove the stopgap left by ${soreSpot.incidentKey}`;

/**
 * A limited sore spot's story stays behind its incident's own permissions: the task names
 * the incident by key, and leaves its title and the stopgap for those who may read it.
 */
function descriptionOf(soreSpot: SoreSpotWithState, home: WorkItemRow, by: Requester): string {
  const limited = needsAccessCheck(soreSpot.audience);
  const incident = limited
    ? soreSpot.incidentKey
    : `${soreSpot.incidentKey} (${soreSpot.incidentTitle})`;
  const stopgap = limited
    ? `The stopgap is named in the sore spot's review, for people who may read ${soreSpot.incidentKey}.`
    : `The stopgap: ${soreSpot.stopgap ?? ''}`;
  return [
    `The sore spot for ${incident} healed on ${formatDate(soreSpot.stateAt)}: every follow-up is done, and deployed where it has code.`,
    stopgap,
    `It was the only protection until ${home.itemKey} shipped. It can go now.`,
    `Opened from Sore Spot by ${by.name ?? 'a named person'}.`,
  ].join('\n');
}

async function labelsOf(soreSpot: SoreSpotWithState, home: WorkItemRow): Promise<string[]> {
  if (soreSpot.world === 'sample') return [SAMPLE_LABEL, CLEANUP_LABEL];
  return (await isOwnDemoRecord(home)) ? [OWN_LABEL, CLEANUP_LABEL] : [CLEANUP_LABEL];
}

async function createCleanup(soreSpot: SoreSpotWithState, by: Requester): Promise<WorkItemRef> {
  const home = await homeOf(soreSpot);
  const project = await readProject(home.projectKey);
  if (!(await canCreateIn(project.id)))
    throw new UserError(
      `Opening the cleanup task needs the right to create work in ${project.key}.`,
    );
  const title = titleOf(soreSpot);
  const created = await createIssue({
    projectId: project.id,
    issueTypeId: await findPlainIssueType(project.id),
    title,
    description: descriptionOf(soreSpot, home, by),
    labels: await labelsOf(soreSpot, home),
  });
  // A task made beside the viewer's own incident goes when that incident is removed.
  if (await isOwnDemoRecord(home)) {
    await rememberCreated({
      origin: 'form',
      batchId: 'own-incident',
      kind: 'issue',
      recordId: created.id,
      recordKey: created.key,
      title: 'cleanup',
    });
  }
  return { id: created.id, key: created.key, title };
}

async function requireHealedStopgap(soreSpotId: string): Promise<SoreSpotWithState> {
  const soreSpot = await findSoreSpot(soreSpotId);
  if (!soreSpot) throw new UserError('This sore spot no longer exists.');
  if (soreSpot.state !== 'healed')
    throw new UserError(
      'The stopgap stays until the sore spot heals. Until then it is the only protection.',
    );
  if (!hasStopgap(soreSpot)) throw new UserError('No stopgap was named for this sore spot.');
  if (!(await canEdit(soreSpot.incidentId)))
    throw new UserError('Opening the cleanup task needs the right to edit the incident.');
  return soreSpot;
}

/** Opens the cleanup task once. Asking again returns the task already opened. */
export async function openCleanupTask(soreSpotId: string, by: Requester): Promise<WorkItemRef> {
  const soreSpot = await requireHealedStopgap(soreSpotId);
  const existing = await findCleanup(soreSpotId);
  if (existing) return existing;
  const cleanup = await createCleanup(soreSpot, by);
  await recordDecision({
    soreSpotId,
    kind: OPENED,
    byAccountId: by.accountId,
    byName: by.name,
    reason: `${cleanup.key}: ${cleanup.title}`,
    detail: { issueId: cleanup.id, issueKey: cleanup.key, title: cleanup.title },
    world: soreSpot.world,
  });
  return cleanup;
}
