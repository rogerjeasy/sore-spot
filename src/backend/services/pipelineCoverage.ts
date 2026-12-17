/**
 * A sore spot whose places span several repositories heals only once each has reported a
 * deployment still standing (core/pipelineReport.ts, awaitedRepositories). Until then a
 * report is partial evidence, and heals nothing. Read from the decisions each report left.
 */
import type { Reach, ReportedRepository } from '../../core/pipelineReport';
import { awaitedRepositories } from '../../core/pipelineReport';
import { normalizeRepository } from '../../core/paths';
import type { BridgeDeploymentRequest } from '../../shared/bridge/protocol';
import { listEntriesOf } from '../store/catalogue/footprint';
import { listDecisions } from '../store/ledger/decisions';
import type { Subject } from './pipelineDeployment';

interface ReportDetail {
  followUpId?: string;
  repository?: string;
  singleRepository?: boolean;
}

/**
 * The repositories whose latest report for this follow-up, since it was last reopened, is a
 * deployment still standing (not rolled back), as the decisions kept them.
 */
async function standingReports(subject: Subject): Promise<ReportedRepository[]> {
  const reopenedAt = Date.parse(subject.item.reopenedAt ?? '');
  const decisions = (await Promise.all(subject.soreSpots.map((each) => listDecisions(each.id))))
    .flat()
    .filter((decision) => /^pipeline_(deployment|rollback)$/.test(decision.kind))
    .filter((decision) => Number.isNaN(reopenedAt) || Date.parse(decision.at ?? '') > reopenedAt)
    .sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
  const latest = new Map<string, { kind: string; detail: ReportDetail }>();
  for (const decision of decisions) {
    const detail = (decision.detail ?? {}) as ReportDetail;
    const repository = normalizeRepository(detail.repository);
    if (detail.followUpId !== subject.item.id || !repository) continue;
    latest.set(repository, { kind: decision.kind, detail });
  }
  return [...latest.values()]
    .filter((each) => each.kind === 'pipeline_deployment')
    .map(({ detail }) => ({
      repository: detail.repository ?? '',
      singleRepository: detail.singleRepository === true,
    }));
}

/** How many repositories the follow-up's sore spots name are still to report, this one aside. */
export async function awaitedAfter(
  subject: Subject,
  request: BridgeDeploymentRequest,
  reach: Reach,
): Promise<number> {
  if (request.state !== 'successful') return 0;
  const places = await listEntriesOf(subject.soreSpots.map((soreSpot) => soreSpot.id));
  const reported = [
    ...(await standingReports(subject)),
    { repository: request.repository, singleRepository: reach.singleRepository },
  ];
  return awaitedRepositories(places, reported).length;
}
