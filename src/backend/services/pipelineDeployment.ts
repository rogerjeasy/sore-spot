/**
 * A deployment reported by a real pipeline through the paired bridge, such as a GitHub Actions
 * run after its deploy job. It goes where the test pipeline's goes: into Jira's own deployment
 * records, and into the ledger as evidence (E6). Then the ordinary healing rule decides.
 * Nothing here sets a state.
 *
 * It is the pipeline's word, said with the pairing secret, and it is labelled so: Jira, the
 * card and the history name the pipeline and its run, never a person, and never "by hand".
 * The test pipeline's setting does not apply: this is a real pipeline. Only a deployment to
 * production is recorded, only for a follow-up of a sore spot, and each run only once.
 */
import type { BridgeDeploymentReply, BridgeDeploymentRequest } from '../../shared/bridge/protocol';
import type { ReportedRun } from '../jira/deployments';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItemByKey, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { recordDecision } from '../store/ledger/decisions';
import { latestEvidence, recordEvidence } from '../store/ledger/evidence';
import type { EvidenceRow, SoreSpotWithState, WorkItemRow } from '../store/rows';
import { readSettings } from '../store/support/settings';
import { requestChange } from '../writer/effects';
import { settleForWorkItem } from './lifecycle';

interface Subject {
  item: WorkItemRow;
  soreSpots: SoreSpotWithState[];
  latest?: EvidenceRow;
}

type Held = Pick<EvidenceRow, 'kind' | 'state' | 'deploymentSeq'>;

/** "acme/app workflow Deploy": the pipeline, as Jira lists it. */
export const pipelineName = (request: BridgeDeploymentRequest): string =>
  `${request.repository} ${request.pipeline.name}`;

/** "Reported by GitHub Actions, acme/app workflow Deploy run 42": kept with the evidence. */
export function reportLine(request: BridgeDeploymentRequest): string {
  const { provider, runNumber, runId } = request.pipeline;
  const what = request.state === 'successful' ? 'Reported' : 'Rollback reported';
  return `${what} by ${provider}, ${pipelineName(request)} run ${runNumber ?? runId}`;
}

/** The history's line: the report, where it went, which commit, and the run's link. */
export function historyLine(request: BridgeDeploymentRequest, key: string): string {
  const commit = request.commit ? `, commit ${request.commit.slice(0, 12)}` : '';
  const link = request.pipeline.link ? ` ${request.pipeline.link}` : '';
  return `${key}: ${reportLine(request)}, to ${request.environment.name}${commit}.${link}`;
}

/** The same run, saying the same thing again: a retry, recorded once. */
export const isSameRun = (held: Held | undefined, request: BridgeDeploymentRequest): boolean =>
  held?.kind === 'E6' &&
  held.state === request.state &&
  held.deploymentSeq === request.pipeline.runId;

/** A rollback takes back a deployment on record. With none, it would only mislead the rule. */
export const hasNothingToRollBack = (
  held: Held | undefined,
  request: BridgeDeploymentRequest,
): boolean => request.state === 'rolled_back' && held?.state !== 'successful';

async function loadFollowUp(key: string): Promise<Subject | undefined> {
  const item = await findWorkItemByKey(key);
  if (!item) return undefined;
  const roles = (await listRolesOfWorkItems([item.id])).filter(
    (role) => role.role === 'follow_up' || role.role === 'possible',
  );
  if (roles.length === 0) return undefined;
  const [soreSpots, evidence] = await Promise.all([
    findSoreSpots(roles.map((role) => role.soreSpotId)),
    latestEvidence([item.id]),
  ]);
  return { item, soreSpots, latest: evidence[0] };
}

async function writeDown(subject: Subject, request: BridgeDeploymentRequest): Promise<void> {
  const reason = historyLine(request, subject.item.itemKey);
  const kind = request.state === 'successful' ? 'pipeline_deployment' : 'pipeline_rollback';
  for (const soreSpot of subject.soreSpots) {
    await recordDecision({
      soreSpotId: soreSpot.id,
      kind,
      reason,
      detail: {
        followUpId: subject.item.id,
        repository: request.repository,
        pipeline: request.pipeline,
        environment: request.environment,
        commit: request.commit,
      },
      world: soreSpot.world,
    });
  }
  // Evidence E6: a pipeline's report. The run's id is its sequence, so a retry is known.
  await recordEvidence({
    workItemId: subject.item.id,
    kind: 'E6',
    state: request.state,
    readHow: reportLine(request),
    deploymentSeq: request.pipeline.runId,
    world: subject.item.world,
  });
}

const runOf = (request: BridgeDeploymentRequest): ReportedRun => ({
  provider: request.pipeline.provider,
  pipeline: pipelineName(request),
  line: reportLine(request),
  link: request.pipeline.link,
  environment: request.environment.name,
});

/** Into Jira's own deployment records, as the test pipeline writes, under the pipeline's name. */
async function submitToJira(subject: Subject, request: BridgeDeploymentRequest): Promise<void> {
  const { site } = await readSettings();
  await requestChange(
    {
      kind: 'deployment',
      record: {
        issueId: subject.item.id,
        issueKey: subject.item.itemKey,
        state: request.state,
        sequence: request.pipeline.runId,
        recordedBy: request.pipeline.provider,
        siteUrl: site.baseUrl,
        reported: runOf(request),
      },
    },
    `pipeline:${request.pipeline.runId}:${request.state}`,
  );
}

/** Records one follow-up's deployment and lets the rule decide. Returns the states it moved. */
async function recordFor(subject: Subject, request: BridgeDeploymentRequest): Promise<number> {
  await writeDown(subject, request);
  await submitToJira(subject, request);
  const settled = await settleForWorkItem(
    subject.item.id,
    request.state === 'successful' ? 'lifecycle' : 'rollback',
  );
  return settled.filter((each) => each.changed).length;
}

const notProduction = (request: BridgeDeploymentRequest): string =>
  `Only a deployment to production can heal a sore spot. ${request.environment.name} is a ${request.environment.type} environment, so nothing was recorded.`;

const noFollowUp = (request: BridgeDeploymentRequest): string =>
  `None of ${request.keys.join(', ')} is a follow-up of a sore spot, so nothing was recorded.`;

export async function receivePipelineDeployment(
  request: BridgeDeploymentRequest,
): Promise<BridgeDeploymentReply> {
  const reply: BridgeDeploymentReply = {
    kind: 'deployment',
    followUps: 0,
    recorded: 0,
    already: 0,
    changed: 0,
  };
  if (request.environment.type !== 'production') return { ...reply, note: notProduction(request) };
  for (const key of request.keys) {
    const subject = await loadFollowUp(key);
    if (!subject) continue;
    reply.followUps += 1;
    if (isSameRun(subject.latest, request)) reply.already += 1;
    if (isSameRun(subject.latest, request) || hasNothingToRollBack(subject.latest, request))
      continue;
    reply.changed += await recordFor(subject, request);
    reply.recorded += 1;
  }
  return reply.followUps === 0 ? { ...reply, note: noFollowUp(request) } : reply;
}
