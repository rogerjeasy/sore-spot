/** The sample world's catalogue rows: work items, sore spots, their words, places and roles. */
import type { FollowUpEvaluation } from '../../core/lifecycle';
import type { StatusCategory } from '../../shared/domain';
import { SAMPLE_DEPLOYMENT } from '../../shared/healingWords';
import { saveCardVersion } from '../store/catalogue/cards';
import { addEntry } from '../store/catalogue/footprint';
import { createSoreSpot } from '../store/catalogue/soreSpots';
import { proposeRole, saveWorkItem } from '../store/catalogue/workItems';
import { newId, nowIso } from '../store/db';
import { recordEvidence } from '../store/ledger/evidence';
import { appendTransition } from '../store/ledger/transitions';
import { addKnownFile } from '../store/support/records';
import type { StoryClock } from './dates';
import type { CreatedRecord, CreatedWorld } from './jiraRecords';
import type { Ref, SampleRole, SampleSoreSpot, SampleWorld } from './types';

const WORLD = 'sample' as const;
const STATUS_NAME: Record<StatusCategory, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

export interface LoadContext {
  world: SampleWorld;
  created: CreatedWorld;
  clock: StoryClock;
  /** The sore spot of each incident. */
  soreSpotIds: Map<Ref, string>;
  /** Puts the keys Jira gave in place of the story's keys. */
  localize(text: string): string;
}

export const recordOf = (context: LoadContext, ref: Ref): CreatedRecord => {
  const record = context.created.records.get(ref);
  if (!record) throw new Error(`The sample world names a record it does not define: ${ref}`);
  return record;
};

async function loadWorkItems(context: LoadContext): Promise<void> {
  const { clock, created } = context;
  for (const record of created.records.values()) {
    const { issue } = record;
    await saveWorkItem({
      id: record.id,
      itemKey: record.key,
      title: issue.title,
      projectKey: created.project.key,
      statusName: STATUS_NAME[issue.status],
      statusCategory: issue.status,
      declined: issue.declined === true,
      priorityName: issue.priority,
      assigneeName: issue.owner,
      createdAt: clock.at(issue.createdOn),
      doneAt: issue.doneOn ? clock.at(issue.doneOn) : undefined,
      world: WORLD,
      refreshedAt: nowIso(),
    });
  }
}

async function loadPlaces(
  context: LoadContext,
  soreSpot: SampleSoreSpot,
  soreSpotId: string,
): Promise<void> {
  const { world, clock } = context;
  const shared = { soreSpotId, repository: world.repository, status: 'approved' as const };
  const services = recordOf(context, soreSpot.incident).issue.services ?? [];
  for (const serviceName of services) {
    await addEntry({
      soreSpotId,
      kind: 'service',
      serviceName,
      source: 'records',
      status: 'approved',
    });
  }
  for (const file of soreSpot.files) {
    await addEntry({
      ...shared,
      ...file,
      kind: 'file',
      source: 'sample',
      addedByName: soreSpot.owner,
    });
  }
  for (const { addedOn, ...rhyme } of soreSpot.rhymes) {
    const text = {
      reason: context.localize(rhyme.reason),
      watchFor: context.localize(rhyme.watchFor),
    };
    const by = { addedByName: soreSpot.owner, addedAt: clock.at(addedOn) };
    await addEntry({ ...shared, ...rhyme, ...text, ...by, kind: 'rhyme', source: 'sample' });
  }
}

async function loadRole(context: LoadContext, role: SampleRole, soreSpotId: string): Promise<void> {
  const record = recordOf(context, role.ref);
  await proposeRole({
    soreSpotId,
    workItemId: record.id,
    role: role.role,
    codeStatement: role.codeStatement ?? 'unknown',
    status: role.role === 'possible' ? 'proposed' : 'approved',
  });
  if (!role.deployedOn) return;
  await recordEvidence({
    workItemId: record.id,
    kind: 'E1',
    state: 'successful',
    readHow: role.deployedHow ?? SAMPLE_DEPLOYMENT,
    world: WORLD,
    at: context.clock.at(role.deployedOn),
  });
}

/** What the rule would have seen on the day a sample sore spot healed. */
function healingEvidence(context: LoadContext, soreSpot: SampleSoreSpot): unknown {
  const followUps = soreSpot.roles
    .filter((role) => role.role === 'follow_up')
    .map((role): FollowUpEvaluation & { title: string } => {
      const record = recordOf(context, role.ref);
      const at = context.clock.at(role.deployedOn ?? record.issue.doneOn ?? soreSpot.resolvedOn);
      return {
        workItemId: record.id,
        key: record.key,
        title: record.issue.title,
        counts: true,
        verdict: role.deployedOn ? 'deployed' : 'done_no_code',
        doneAt: at,
        hasCode: role.deployedOn !== undefined,
        evidence: role.deployedOn
          ? { kind: 'E1', state: 'successful', at, readHow: role.deployedHow ?? SAMPLE_DEPLOYMENT }
          : undefined,
      };
    });
  return { incidentId: recordOf(context, soreSpot.incident).id, followUps };
}

async function loadTransitions(context: LoadContext, soreSpot: SampleSoreSpot, soreSpotId: string) {
  const { clock } = context;
  const step = { soreSpotId, cause: 'sample' as const, evidence: { sample: true } };
  await appendTransition({ ...step, state: 'proposed', at: clock.at(soreSpot.proposedOn) });
  if (soreSpot.openedOn)
    await appendTransition({ ...step, state: 'open', at: clock.at(soreSpot.openedOn) });
  if (!soreSpot.healedOn) return;
  const evidence = healingEvidence(context, soreSpot);
  await appendTransition({ ...step, state: 'healed', evidence, at: clock.at(soreSpot.healedOn) });
}

async function loadSoreSpot(context: LoadContext, soreSpot: SampleSoreSpot): Promise<void> {
  const { clock, created } = context;
  const incident = recordOf(context, soreSpot.incident);
  const soreSpotId = newId();
  context.soreSpotIds.set(soreSpot.incident, soreSpotId);
  await createSoreSpot({
    id: soreSpotId,
    incidentId: incident.id,
    incidentKey: incident.key,
    incidentTitle: incident.issue.title,
    projectKey: created.project.key,
    priorityName: incident.issue.priority,
    isMajor: false,
    hasSecurityLevel: soreSpot.audience === 'limited',
    occurredAt: clock.at(soreSpot.occurredOn),
    resolvedAt: clock.at(soreSpot.resolvedOn),
    ownerName: soreSpot.owner,
    team: soreSpot.team,
    audience: soreSpot.audience,
    stopgap: soreSpot.stopgap ? context.localize(soreSpot.stopgap) : undefined,
    world: WORLD,
    origin: 'sample',
    createdAt: clock.at(soreSpot.proposedOn),
  });
  if (soreSpot.words && soreSpot.openedOn) {
    await saveCardVersion({
      soreSpotId,
      whatHappened: context.localize(soreSpot.words.whatHappened),
      watchFor: context.localize(soreSpot.words.watchFor),
      incidentTitle: incident.issue.title,
      status: 'approved',
      authorName: soreSpot.owner,
      approvedByName: soreSpot.owner,
      approvedAt: clock.at(soreSpot.openedOn),
    });
  }
  await loadPlaces(context, soreSpot, soreSpotId);
  for (const role of soreSpot.roles) await loadRole(context, role, soreSpotId);
  await loadTransitions(context, soreSpot, soreSpotId);
}

export async function loadCatalogue(context: LoadContext): Promise<void> {
  await loadWorkItems(context);
  for (const soreSpot of context.world.soreSpots) await loadSoreSpot(context, soreSpot);
  for (const file of context.world.files) {
    await addKnownFile({ ...file, repository: context.world.repository, world: WORLD });
  }
}
