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
import { normalizeRepository } from '../../core/paths';
import { listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItemByKey, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { listDecisions } from '../store/ledger/decisions';
import { latestEvidence } from '../store/ledger/evidence';
import type { EvidenceRow, SoreSpotWithState, WorkItemRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import type { ScopeBinding } from './bridgeScope';
import { settleForWorkItem } from './lifecycle';
import { awaitedAfter } from './pipelineCoverage';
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
  /** The report was signed by a pairing for that one repository. */
  singleRepository?: boolean;
  pipeline?: Partial<BridgeDeploymentRequest['pipeline']>;
  environment?: BridgeDeploymentRequest['environment'];
  rollbackOf?: number;
  commit?: string;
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

/**
 * The run a rollback that names none takes back: this repository's latest successful report
 * for this follow-up, as its decisions kept it. Undefined when there is none.
 */
async function latestReportedRun(
  subject: Subject,
  repository: string,
): Promise<number | undefined> {
  const wanted = normalizeRepository(repository);
  const runs = (await Promise.all(subject.soreSpots.map((soreSpot) => listDecisions(soreSpot.id))))
    .flat()
    .filter((decision) => decision.kind === 'pipeline_deployment')
    .sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''))
    .map((decision) => (decision.detail ?? {}) as ReportDetail)
    .filter(
      (detail) =>
        detail.followUpId === subject.item.id &&
        normalizeRepository(detail.repository) === wanted &&
        detail.pipeline?.runId,
    );
  return runs.at(-1)?.pipeline?.runId;
}

/**
 * The report as it is for this follow-up: a rollback that names no run, as for a revert the
 * GitHub Action found, takes back the latest one this repository reported for it.
 */
async function requestFor(
  subject: Subject,
  request: BridgeDeploymentRequest,
): Promise<BridgeDeploymentRequest> {
  if (request.state !== 'rolled_back' || request.rollbackOf) return request;
  const rollbackOf = await latestReportedRun(subject, request.repository);
  return rollbackOf ? { ...request, rollbackOf } : request;
}

/** Why a report from this repository is refused for this follow-up; undefined when it may speak. */
async function repositoryRefusalFor(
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
  return repositoryRefusal(verdicts, reach, request.repository);
}

/** What this pipeline wrote down when it first reported this very run, for this follow-up. */
async function writtenDown(
  subject: Subject,
  request: BridgeDeploymentRequest,
): Promise<ReportDetail | undefined> {
  const kind = request.state === 'successful' ? 'pipeline_deployment' : 'pipeline_rollback';
  for (const soreSpot of subject.soreSpots) {
    const found = (await listDecisions(soreSpot.id))
      .filter((decision) => decision.kind === kind)
      .map((decision) => (decision.detail ?? {}) as ReportDetail)
      .find(
        (detail) =>
          detail.followUpId === subject.item.id &&
          detail.pipeline?.runId === request.pipeline.runId,
      );
    if (found) return found;
  }
  return undefined;
}

/** The report as it was written down the first time: a retry's own words change nothing. */
const asWrittenDown = (
  detail: ReportDetail,
  request: BridgeDeploymentRequest,
): BridgeDeploymentRequest => ({
  ...request,
  repository: detail.repository ?? request.repository,
  pipeline: { ...request.pipeline, ...detail.pipeline },
  environment: detail.environment ?? request.environment,
  rollbackOf: detail.rollbackOf ?? request.rollbackOf,
  commit: detail.commit,
});

/**
 * Records one follow-up's report and lets the rule decide. Returns the states it moved. A
 * report while other repositories its sore spots name have not reported is partial: kept as
 * evidence that heals nothing, and not written to Jira's deployment records, where Jira's own
 * search would read it as a production deployment.
 */
async function recordFor(
  subject: Subject,
  request: BridgeDeploymentRequest,
  reach: Reach,
): Promise<number> {
  const awaiting = await awaitedAfter(subject, request, reach);
  await writeDown(subject, request, { singleRepository: reach.singleRepository, awaiting });
  if (awaiting === 0) await submitToJira(subject, request);
  const settled = await settleForWorkItem(
    subject.item.id,
    request.state === 'successful' ? 'lifecycle' : 'rollback',
  );
  return settled.filter((each) => each.changed).length;
}

/**
 * A run already on record: the first try may have died after writing it down, before Jira's
 * record or the settle. Both are safe to repeat, so they are asked for again rather than left
 * to the daily sweep: the record under the same key, rebuilt from what was written down, and the
 * settle as a queued job. Only for a retry from the repository that first reported the run.
 */
async function finishEarlier(
  subject: Subject,
  request: BridgeDeploymentRequest,
): Promise<string | undefined> {
  const detail = await writtenDown(subject, request);
  if (!detail) return undefined;
  if (normalizeRepository(detail.repository) !== normalizeRepository(request.repository))
    return 'this run was reported from another repository, so this report was refused';
  // A partial report was never Jira's to read as a deployment.
  if (subject.latest?.state !== 'unclear')
    await submitToJira(subject, asWrittenDown(detail, request));
  await enqueue({
    type: 'settle',
    cause: request.state === 'successful' ? 'lifecycle' : 'rollback',
    workItemIds: [subject.item.id],
  });
  return undefined;
}

/** Said of a retry that was taken: the run was already on record. */
const ALREADY = Symbol('already');

/**
 * Why this follow-up's report is refused, in one plain line; ALREADY for a retry of a run on
 * record, finished again; undefined when it is taken. Its repository is checked first, for a
 * retry too. A retried rollback is not held to the rollback rule: its own evidence is the latest.
 */
async function refusalOf(
  subject: Subject,
  request: BridgeDeploymentRequest,
  reach: Reach,
): Promise<string | typeof ALREADY | undefined> {
  const refused = await repositoryRefusalFor(subject, request, reach);
  if (refused) return refused;
  if (isSameReport(subject.latest, request))
    return (await finishEarlier(subject, request)) ?? ALREADY;
  if (request.state !== 'rolled_back') return undefined;
  if (!request.rollbackOf)
    return `no deployment from ${request.repository} is on record for it, so its rollback was refused`;
  return rollbackRefusal(subject.latest, await earlierReport(subject, request.rollbackOf), request);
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
    const own = await requestFor(subject, request);
    const refusal = await refusalOf(subject, own, reach);
    if (refusal === ALREADY) {
      reply.already += 1;
      continue;
    }
    if (refusal) {
      reply.refused += 1;
      reply.notes.push(`${key}: ${refusal}.`);
      continue;
    }
    reply.changed += await recordFor(subject, own, reach);
    reply.recorded += 1;
  }
  if (reply.followUps === 0) reply.notes.push(noFollowUp(request));
  return reply;
}
