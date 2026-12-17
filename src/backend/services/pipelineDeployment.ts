/**
 * A deployment reported by a real pipeline through the paired bridge, such as a GitHub Actions
 * run after its deploy job. It goes where the test pipeline's goes: into Jira's own deployment
 * records, and into the ledger as evidence (E6). Then the ordinary healing rule decides, and
 * that rule still needs the follow-up to be done: nothing here moves a work item or sets a state.
 *
 * It is the pipeline's word, said with the pairing secret, and it is labelled so: Jira, the
 * card and the history name the pipeline and its run, never a person, and never "by hand".
 * The test pipeline's setting does not apply: this is a real pipeline. The report is bound to
 * what it can know (src/core/pipelineReport.ts): production only, approved follow-ups only,
 * its own repository, each run once, and a rollback only of its own earlier report.
 */
import type { BridgeDeploymentReply, BridgeDeploymentRequest } from '../../shared/bridge/protocol';
import type { EarlierReport } from '../../core/pipelineReport';
import type { Reach } from '../../core/pipelineReport';
import {
  isSameReport,
  repositoryRefusal,
  repositoryVerdict,
  rollbackRefusal,
} from '../../core/pipelineReport';
import { enqueue } from '../jobs/queue';
import { listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItemByKey, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { listDecisions } from '../store/ledger/decisions';
import { latestEvidence } from '../store/ledger/evidence';
import type { EvidenceRow, SoreSpotWithState, WorkItemRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import type { ScopeBinding } from './bridgeScope';
import { settleForWorkItem } from './lifecycle';
import { submitToJira, writeDown } from './pipelineRecord';

export interface Subject {
  item: WorkItemRow;
  soreSpots: SoreSpotWithState[];
  latest?: EvidenceRow;
}

/**
 * Only an approved follow-up: a possible one, or one the marking rule linked and no owner has
 * approved yet, is the owner's to confirm, not a pipeline's.
 */
async function loadFollowUp(key: string): Promise<Subject | undefined> {
  const item = await findWorkItemByKey(key);
  if (!item) return undefined;
  const roles = (await listRolesOfWorkItems([item.id])).filter(
    (role) => role.role === 'follow_up' && role.status === 'approved',
  );
  if (roles.length === 0) return undefined;
  const [soreSpots, evidence] = await Promise.all([
    findSoreSpots(roles.map((role) => role.soreSpotId)),
    latestEvidence([item.id]),
  ]);
  return { item, soreSpots, latest: evidence[0] };
}

interface ReportDetail {
  followUpId?: string;
  repository?: string;
  pipeline?: { runId?: number };
}

/** This pipeline's own report of the run a rollback names, as its decision kept it. */
async function earlierReport(
  subject: Subject,
  runId: number | undefined,
): Promise<EarlierReport | undefined> {
  for (const soreSpot of subject.soreSpots) {
    const found = (await listDecisions(soreSpot.id))
      .filter((decision) => decision.kind === 'pipeline_deployment')
      .map((decision) => (decision.detail ?? {}) as ReportDetail)
      .find((detail) => detail.followUpId === subject.item.id && detail.pipeline?.runId === runId);
    if (found?.repository && runId) return { repository: found.repository, runId };
  }
  return undefined;
}

/** Why this follow-up's report is refused, in one plain line; undefined when it is taken. */
async function refusalFor(
  subject: Subject,
  request: BridgeDeploymentRequest,
  reach: Reach,
): Promise<string | undefined> {
  const places = await listEntriesOf(subject.soreSpots.map((soreSpot) => soreSpot.id));
  const verdicts = subject.soreSpots.map((soreSpot) =>
    repositoryVerdict(
      places.filter((place) => place.soreSpotId === soreSpot.id),
      request.repository,
      reach.singleRepository,
    ),
  );
  const refused = repositoryRefusal(verdicts, reach, request.repository);
  if (refused) return refused;
  if (request.state !== 'rolled_back') return undefined;
  return rollbackRefusal(subject.latest, await earlierReport(subject, request.rollbackOf), request);
}

/** Records one follow-up's report and lets the rule decide. Returns the states it moved. */
async function recordFor(subject: Subject, request: BridgeDeploymentRequest): Promise<number> {
  await writeDown(subject, request);
  await submitToJira(subject, request);
  const settled = await settleForWorkItem(
    subject.item.id,
    request.state === 'successful' ? 'lifecycle' : 'rollback',
  );
  return settled.filter((each) => each.changed).length;
}

/**
 * A run already on record: the first try may have died after writing it down, before Jira's
 * record or the settle. Both are safe to repeat, so they are asked for again rather than left
 * to the daily sweep: the record under the same key, the settle as a queued job.
 */
async function finishEarlier(subject: Subject, request: BridgeDeploymentRequest): Promise<void> {
  await submitToJira(subject, request);
  await enqueue({
    type: 'settle',
    cause: request.state === 'successful' ? 'lifecycle' : 'rollback',
    workItemIds: [subject.item.id],
  });
}

const notProduction = (request: BridgeDeploymentRequest): string =>
  `Only a deployment to production can heal a sore spot. ${request.environment.name} is a ${request.environment.type} environment, so nothing was recorded.`;

const noFollowUp = (request: BridgeDeploymentRequest): string =>
  `None of ${request.keys.join(', ')} is an approved follow-up of a sore spot, so nothing was recorded.`;

/**
 * Whichever secret signed it, a report is bound to the repository it names: the places of each
 * sore spot decide (core/pipelineReport.ts), and one naming no repository only where an admin
 * allowed it.
 */
export async function receivePipelineDeployment(
  request: BridgeDeploymentRequest,
  binding: ScopeBinding,
): Promise<BridgeDeploymentReply> {
  const reply: BridgeDeploymentReply = {
    kind: 'deployment',
    ...{ followUps: 0, recorded: 0, already: 0, refused: 0, changed: 0 },
    notes: [],
  };
  if (request.environment.type !== 'production')
    return { ...reply, notes: [notProduction(request)] };
  const reach: Reach = {
    allowUnnamed: (await readSettings()).unnamedRepositoryReports,
    singleRepository: binding?.singleRepository === true,
  };
  for (const key of request.keys) {
    const subject = await loadFollowUp(key);
    if (!subject) continue;
    reply.followUps += 1;
    if (isSameReport(subject.latest, request)) {
      reply.already += 1;
      await finishEarlier(subject, request);
      continue;
    }
    const refusal = await refusalFor(subject, request, reach);
    if (refusal) {
      reply.refused += 1;
      reply.notes.push(`${key}: ${refusal}.`);
      continue;
    }
    reply.changed += await recordFor(subject, request);
    reply.recorded += 1;
  }
  if (reply.followUps === 0) reply.notes.push(noFollowUp(request));
  return reply;
}
