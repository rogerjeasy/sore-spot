/**
 * Formation: propose a sore spot when an incident is resolved, and refresh the proposal
 * as records arrive (architecture, section 10.1). Formation runs as the app and shows
 * nothing. It approves nothing either: every proposal waits for its incident's owner.
 */
import { defaultAudience } from '../../core/audience';
import { isIncident, proposeRoleOf } from '../../core/records';
import type { Audience, Origin, SoreSpotState, World } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { IssueFacts, LinkedIssueFact } from '../jira/issueFacts';
import { readRecord, readRecords, toWorkItemRow } from '../jira/recordReader';
import { enqueue } from '../jobs/queue';
import { SAMPLE_LABEL } from '../keys';
import { addEntry } from '../store/catalogue/footprint';
import {
  createSoreSpot,
  findSoreSpot,
  findSoreSpotByIncident,
  updateSoreSpot,
} from '../store/catalogue/soreSpots';
import { proposeRole, saveWorkItem } from '../store/catalogue/workItems';
import { newId, nowIso } from '../store/db';
import type { SoreSpotRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { isUnfinished, loadFollowUps } from './followUps';
import { settle } from './lifecycle';
import { noticeProposed } from './proposedNotice';

export interface Formed {
  soreSpotId: string;
  state: SoreSpotState;
  created: boolean;
  world: World;
}

export interface FormOptions {
  origin: Origin;
  settings?: EffectiveSettings;
}

const audienceFor = (incident: IssueFacts, settings: EffectiveSettings): Audience =>
  settings.defaultAudience === 'auto'
    ? defaultAudience(incident.hasSecurityLevel)
    : settings.defaultAudience;

function toSoreSpot(incident: IssueFacts, options: Required<FormOptions>): SoreSpotRow {
  const owner = incident.assignee ?? incident.reporter;
  return {
    id: newId(),
    incidentId: incident.id,
    incidentKey: incident.key,
    incidentTitle: incident.title,
    projectKey: incident.projectKey,
    priorityName: incident.priorityName,
    isMajor: incident.isMajor,
    hasSecurityLevel: incident.hasSecurityLevel,
    occurredAt: incident.createdAt,
    resolvedAt: incident.resolvedAt ?? nowIso(),
    ownerAccountId: owner?.accountId,
    ownerName: owner?.name,
    team: incident.projectName,
    audience: audienceFor(incident, options.settings),
    world: 'real',
    origin: options.origin,
    createdAt: nowIso(),
  };
}

/** The sore spot sits on the services the incident affected, from the moment it is proposed. */
async function addServices(soreSpotId: string, incident: IssueFacts): Promise<void> {
  for (const serviceName of incident.services) {
    await addEntry({
      soreSpotId,
      kind: 'service',
      serviceName,
      source: 'records',
      status: 'approved',
    });
  }
}

/** Proposes what each linked work item is: the fix, a follow-up, or a possible follow-up. */
async function addLinkedWork(
  soreSpotId: string,
  incident: IssueFacts,
  settings: EffectiveSettings,
): Promise<string[]> {
  const linkTypeOf = new Map(
    incident.links.map((link: LinkedIssueFact) => [link.issue.id, link.linkType]),
  );
  const linked = await readRecords([...linkTypeOf.keys()], settings);
  for (const record of linked) {
    const role = proposeRoleOf(record, linkTypeOf.get(record.id) ?? '', settings);
    if (role === 'other') continue;
    await saveWorkItem(toWorkItemRow(record, settings, 'real'));
    await proposeRole({ soreSpotId, workItemId: record.id, role });
  }
  return linked.map((record) => record.id);
}

async function hasLinkedWork(incident: IssueFacts, settings: EffectiveSettings): Promise<boolean> {
  if (incident.links.length === 0) return false;
  const linked = await readRecords(
    incident.links.map((link) => link.issue.id),
    settings,
  );
  const linkTypeOf = new Map(incident.links.map((link) => [link.issue.id, link.linkType]));
  return linked.some(
    (record) => proposeRoleOf(record, linkTypeOf.get(record.id) ?? '', settings) !== 'other',
  );
}

/**
 * A resolved incident, not sample data (the sample loader loads that whole), that promised
 * something. One with no linked work promised nothing, so there is nothing to heal: its sore
 * spot forms when work is linked to it, as the link event brings formation back here.
 */
async function isFormable(incident: IssueFacts, settings: EffectiveSettings): Promise<boolean> {
  if (!isIncident(incident, settings) || incident.statusCategory !== 'done') return false;
  if (incident.labels.includes(SAMPLE_LABEL)) return false;
  if (await findSoreSpotByIncident(incident.id)) return true;
  return hasLinkedWork(incident, settings);
}

async function findOrCreate(
  incident: IssueFacts,
  options: Required<FormOptions>,
): Promise<{ soreSpot: SoreSpotRow; created: boolean }> {
  const created = await createSoreSpot(toSoreSpot(incident, options));
  const soreSpot = await findSoreSpotByIncident(incident.id);
  if (!soreSpot) throw new Error('The sore spot could not be stored.');
  if (!created) {
    await updateSoreSpot(soreSpot.id, {
      incidentTitle: incident.title,
      priorityName: incident.priorityName,
      isMajor: incident.isMajor,
    });
  }
  return { soreSpot, created };
}

const isNewlyProposed = (settled: { state: SoreSpotState; changed: boolean }, created: boolean) =>
  settled.state === 'proposed' && (created || settled.changed);

/** The owner hears once that a sore spot was proposed, with how much is unfinished. */
async function tellOwner(
  soreSpotId: string,
  incident: IssueFacts,
  settings: EffectiveSettings,
): Promise<void> {
  const proposed = await findSoreSpot(soreSpotId);
  if (!proposed) return;
  const followUps = await loadFollowUps([proposed], settings);
  await noticeProposed(soreSpotId, incident, followUps.filter(isUnfinished).length);
}

/**
 * Forms, or refreshes, the sore spot of one incident. Returns undefined when the record
 * is outside Sore Spot: not readable by the app, not an incident, or not yet resolved.
 */
export async function formSoreSpot(
  incidentId: string,
  options: FormOptions,
): Promise<Formed | undefined> {
  const settings = options.settings ?? (await readSettings());
  const incident = await readRecord(incidentId, settings);
  if (!incident || !(await isFormable(incident, settings))) return undefined;
  const { soreSpot, created } = await findOrCreate(incident, { ...options, settings });
  if (soreSpot.world === 'sample') return undefined;
  await addServices(soreSpot.id, incident);
  const linkedIds = await addLinkedWork(soreSpot.id, incident, settings);
  const existing = created ? undefined : await findSoreSpot(soreSpot.id);
  const settled = await settle(
    { soreSpot, current: existing?.state },
    {
      cause: options.origin === 'scan' ? 'scan' : 'formation',
      fromScan: options.origin === 'scan',
      settings,
    },
  );
  await enqueue({ type: 'mark', issueIds: [incident.id, ...linkedIds] });
  // The site scan reads history: the owners of old incidents are not messaged on install day.
  // They find their proposals on the board; a newly resolved incident tells its owner once.
  if (options.origin !== 'scan' && isNewlyProposed(settled, created))
    await tellOwner(soreSpot.id, incident, settings);
  return { soreSpotId: soreSpot.id, state: settled.state, created, world: soreSpot.world };
}
