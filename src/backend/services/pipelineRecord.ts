/**
 * How a pipeline's report is written down: a decision on each sore spot it follows up, the
 * evidence (E6) the healing rule reads, and a record in Jira's own deployment records. Every
 * line names the pipeline and its run, never a person.
 */
import type { BridgeDeploymentRequest } from '../../shared/bridge/protocol';
import { sequenceOf } from '../../core/pipelineReport';
import type { ReportedRun } from '../jira/deployments';
import { recordDecision } from '../store/ledger/decisions';
import { recordEvidence } from '../store/ledger/evidence';
import { readSettings } from '../store/support/settings';
import { requestChange } from '../writer/effects';
import type { Subject } from './pipelineDeployment';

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
  const undone = request.rollbackOf
    ? `, taking back the deployment of run ${request.rollbackOf}`
    : '';
  const link = request.pipeline.link ? ` ${request.pipeline.link}` : '';
  return `${key}: ${reportLine(request)}, to ${request.environment.name}${commit}${undone}.${link}`;
}

export async function writeDown(subject: Subject, request: BridgeDeploymentRequest): Promise<void> {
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
        rollbackOf: request.rollbackOf,
        commit: request.commit,
      },
      world: soreSpot.world,
    });
  }
  // Evidence E6: a pipeline's report. Its run is its sequence, so a retry and a rollback know it.
  // It is dated when Sore Spot receives it: the GitHub Action's deployment mode sends no
  // deployment time, and report from the deploy job itself, so receipt follows the deployment.
  // A report sent long after its deployment (a re-run) is dated late, and may pass the 7-day
  // rule it would have failed (core/lifecycle.ts).
  await recordEvidence({
    workItemId: subject.item.id,
    kind: 'E6',
    state: request.state,
    readHow: reportLine(request),
    deploymentSeq: sequenceOf(request),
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
export async function submitToJira(subject: Subject, request: BridgeDeploymentRequest) {
  const { site } = await readSettings();
  const sequence = sequenceOf(request);
  await requestChange(
    {
      kind: 'deployment',
      record: {
        issueId: subject.item.id,
        issueKey: subject.item.itemKey,
        state: request.state,
        sequence,
        recordedBy: request.pipeline.provider,
        siteUrl: site.baseUrl,
        reported: runOf(request),
      },
    },
    `pipeline:${sequence}:${request.state}`,
  );
}
