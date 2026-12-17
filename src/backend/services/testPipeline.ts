/**
 * The test pipeline (architecture, section 7.4): on a site with no pipeline, a named person
 * records a production deployment for a follow-up. The record goes into Jira's own
 * deployment records, and the ordinary healing rule decides. Nothing here sets a state.
 *
 * A hand-recorded deployment is a named person's statement. It is never presented as a
 * pipeline's: the card and the history say "recorded by hand by" that person.
 */
import type { DeploymentState } from '../../shared/domain';
import { formatDate } from '../../shared/format';
import type { EffectiveSettings } from '../../shared/settings';
import { SENTENCE } from '../../shared/words';
import { canEdit } from '../jira/viewerReader';
import { moveToCategory } from '../jira/writes';
import type { Requester } from '../requester';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItem, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import { latestEvidence, recordEvidence } from '../store/ledger/evidence';
import type { EvidenceRow, SoreSpotWithState, WorkItemRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { requestChange } from '../writer/effects';
import { isOwnDemoRecord } from './demoRecords';
import type { Settled } from './lifecycle';
import { settleForWorkItem } from './lifecycle';
import { UserError } from './workItems';

export interface DeploymentRequest {
  followUpId: string;
  state: DeploymentState;
  by: Requester;
}

interface Subject {
  item: WorkItemRow;
  soreSpots: SoreSpotWithState[];
  latest?: EvidenceRow;
}

async function loadSubject(followUpId: string): Promise<Subject> {
  const [item, roles, evidence] = await Promise.all([
    findWorkItem(followUpId),
    listRolesOfWorkItems([followUpId]),
    latestEvidence([followUpId]),
  ]);
  const followUpOf = roles.filter((role) => role.role === 'follow_up' || role.role === 'possible');
  if (!item || followUpOf.length === 0)
    throw new UserError('This work item is not a follow-up of any sore spot.');
  const soreSpots = await findSoreSpots(followUpOf.map((role) => role.soreSpotId));
  return { item, soreSpots, latest: evidence[0] };
}

/** Anyone who may edit every incident a follow-up follows up may record a deployment for it. */
async function requireRight(subject: Subject, settings: EffectiveSettings): Promise<void> {
  // Sample and "Make your own incident" records have no real pipeline, on any site.
  if (!settings.testPipelineOn && !(await isOwnDemoRecord(subject.item))) {
    throw new UserError(
      'The test pipeline is off on this site. A pipeline reports deployments to Jira here.',
    );
  }
  const rights = await Promise.all(
    subject.soreSpots.map((soreSpot) => canEdit(soreSpot.incidentId)),
  );
  // A deployment counts for every incident the follow-up follows up: each one needs the right.
  if (rights.length === 0 || !rights.every(Boolean)) {
    throw new UserError(
      'Recording a deployment needs the right to edit the incident, and every other incident it follows up.',
    );
  }
}

function requireSequence(subject: Subject, state: DeploymentState): number {
  if (state === 'successful') return Math.floor(Date.now() / 1000);
  const deployed = subject.latest?.state === 'successful' && subject.latest.kind === 'E3';
  if (!deployed || !subject.latest?.deploymentSeq) {
    throw new UserError(
      'Only a deployment recorded through the test pipeline can be rolled back here.',
    );
  }
  return subject.latest.deploymentSeq;
}

const readHow = (state: DeploymentState, by: Requester): string => {
  const what = state === 'successful' ? SENTENCE.byHand : 'Rollback recorded by hand';
  return `${what} by ${by.name ?? 'a named person'}, ${SENTENCE.testPipeline}, on ${formatDate(new Date().toISOString())}.`;
};

/**
 * For a record Sore Spot itself created, the button does two things, and says so: it
 * moves the follow-up to done, as the merge of its change would, and records the deployment.
 * Nobody's real work is ever moved.
 */
async function finishDemoFollowUp(subject: Subject): Promise<void> {
  if (subject.item.statusCategory === 'done') return;
  if (!(await isOwnDemoRecord(subject.item))) {
    throw new UserError(
      'Move this work item to done first. A deployment is recorded for finished work.',
    );
  }
  const moved = await moveToCategory(subject.item.id, 'done');
  if (!moved)
    throw new UserError('This work item could not be moved to done. Move it by hand, then record.');
}

async function writeDown(
  subject: Subject,
  request: DeploymentRequest,
  sequence: number,
): Promise<void> {
  const { state, by } = request;
  const how = readHow(state, by);
  const kind = state === 'successful' ? 'record_deployment' : 'record_rollback';
  for (const soreSpot of subject.soreSpots) {
    await recordDecision({
      soreSpotId: soreSpot.id,
      kind,
      byAccountId: by.accountId,
      byName: by.name,
      reason: `${subject.item.itemKey}: ${how}`,
      detail: { followUpId: subject.item.id, sequence },
      world: soreSpot.world,
    });
  }
  // Evidence E3: Sore Spot's own record of a deployment it submitted.
  await recordEvidence({
    workItemId: subject.item.id,
    kind: 'E3',
    state,
    readHow: how,
    byAccountId: by.accountId,
    byName: by.name,
    deploymentSeq: sequence,
    world: subject.item.world,
  });
}

export async function recordDeployment(request: DeploymentRequest): Promise<Settled[]> {
  const settings = await readSettings();
  const subject = await loadSubject(request.followUpId);
  await requireRight(subject, settings);
  const sequence = requireSequence(subject, request.state);
  if (request.state === 'successful') await finishDemoFollowUp(subject);
  await writeDown(subject, request, sequence);
  await requestChange(
    {
      kind: 'deployment',
      record: {
        issueId: subject.item.id,
        issueKey: subject.item.itemKey,
        state: request.state,
        sequence,
        recordedBy: request.by.name ?? 'a named person',
        siteUrl: settings.site.baseUrl,
      },
    },
    `${sequence}:${request.state}`,
  );
  // The lifecycle rule runs at once. It sees the evidence and decides, as for any other.
  return settleForWorkItem(
    subject.item.id,
    request.state === 'successful' ? 'lifecycle' : 'rollback',
  );
}
