/**
 * What a pipeline's reports for a follow-up left in the decision ledger: the run a rollback
 * names, and the run each repository's latest report is of.
 */
import type { BridgeDeploymentRequest } from '../../shared/bridge/protocol';
import type { EarlierReport } from '../../core/pipelineReport';
import { normalizeRepository } from '../../core/paths';
import { listDecisions } from '../store/ledger/decisions';
import type { Subject } from './pipelineDeployment';

export interface ReportDetail {
  followUpId?: string;
  repository?: string;
  pipeline?: Partial<BridgeDeploymentRequest['pipeline']>;
  environment?: BridgeDeploymentRequest['environment'];
  rollbackOf?: number;
  commit?: string;
}

/** This pipeline's own report of the run a rollback names, as its decision kept it. */
export async function earlierReport(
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
export async function latestReportedRun(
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
 * The run this repository's latest report for the follow-up is of, while no rollback of it is
 * on record: a rollback of it may go, whatever evidence came since.
 */
export async function standingRun(
  subject: Subject,
  repository: string,
): Promise<number | undefined> {
  const run = await latestReportedRun(subject, repository);
  const decisions = await Promise.all(subject.soreSpots.map((each) => listDecisions(each.id)));
  const rolledBack = decisions
    .flat()
    .filter((decision) => decision.kind === 'pipeline_rollback')
    .map((decision) => (decision.detail ?? {}) as ReportDetail)
    .some((detail) => detail.followUpId === subject.item.id && detail.rollbackOf === run);
  return rolledBack ? undefined : run;
}
