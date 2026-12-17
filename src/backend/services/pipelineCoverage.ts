/**
 * A sore spot whose places span several repositories heals only once each has reported a
 * deployment still standing (core/pipelineReport.ts, awaitedRepositories): not rolled back,
 * since the follow-up was last reopened, and not more than 7 days before Done. Until then a
 * report is partial evidence, and heals nothing. Read from the decisions each report left.
 * Done may come after the last report, so coverage is judged again when the follow-up settles;
 * and Jira's own deployment search, which cannot say which repository deployed, heals nothing
 * while a repository is awaited.
 */
import { daysDeployedBeforeDone } from '../../core/lifecycle';
import type {
  EarlierReport,
  Reach,
  ReportedRepository,
  SiblingReports,
} from '../../core/pipelineReport';
import { awaitedRepositories } from '../../core/pipelineReport';
import { normalizeRepository } from '../../core/paths';
import type { BridgeDeploymentRequest } from '../../shared/bridge/protocol';
import { listEntriesOf } from '../store/catalogue/footprint';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItem, listRolesOfWorkItems } from '../store/catalogue/workItems';
import { listDecisions } from '../store/ledger/decisions';
import { latestEvidence, recordEvidence } from '../store/ledger/evidence';
import type { FootprintEntryRow, SoreSpotWithState, WorkItemRow } from '../store/rows';

/** The follow-up and the sore spots it is an approved follow-up of. */
export interface Covered {
  item: WorkItemRow;
  soreSpots: SoreSpotWithState[];
}

interface ReportDetail {
  followUpId?: string;
  repository?: string;
  singleRepository?: boolean;
  pipeline?: { runId?: number };
}

interface StandingReport extends ReportedRepository {
  runId?: number;
  at: string;
}

/**
 * Each repository's latest report for this follow-up, since it was last reopened, when it is a
 * deployment still standing (not rolled back), as the decisions kept them.
 */
async function latestReports(subject: Covered): Promise<StandingReport[]> {
  const reopenedAt = Date.parse(subject.item.reopenedAt ?? '');
  const decisions = (await Promise.all(subject.soreSpots.map((each) => listDecisions(each.id))))
    .flat()
    .filter((decision) => /^pipeline_(deployment|rollback)$/.test(decision.kind))
    .filter((decision) => Number.isNaN(reopenedAt) || Date.parse(decision.at ?? '') > reopenedAt)
    .sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
  const latest = new Map<string, { kind: string; at: string; detail: ReportDetail }>();
  for (const decision of decisions) {
    const detail = (decision.detail ?? {}) as ReportDetail;
    const repository = normalizeRepository(detail.repository);
    if (detail.followUpId !== subject.item.id || !repository) continue;
    latest.set(repository, { kind: decision.kind, at: decision.at ?? '', detail });
  }
  return [...latest.values()]
    .filter((each) => each.kind === 'pipeline_deployment')
    .map(({ at, detail }) => ({
      repository: detail.repository ?? '',
      singleRepository: detail.singleRepository === true,
      runId: detail.pipeline?.runId,
      at,
    }));
}

/** The standing reports that may cover their repository: none more than 7 days before Done. */
const freshReports = async (subject: Covered): Promise<StandingReport[]> =>
  (await latestReports(subject)).filter(
    (report) => daysDeployedBeforeDone(report.at, subject.item.doneAt) === undefined,
  );

/**
 * For a rollback: the run this repository's latest standing report is of, and whether the
 * evidence on record is another repository's standing report for this follow-up, as when a
 * sore spot spans repositories and another reported since.
 */
export async function siblingReports(
  subject: Covered,
  repository: string,
  heldSeq: number | undefined,
): Promise<SiblingReports> {
  const wanted = normalizeRepository(repository);
  const reports = await latestReports(subject);
  const own = reports.find((report) => normalizeRepository(report.repository) === wanted);
  const heldBySibling =
    heldSeq !== undefined &&
    reports.some(
      (report) => normalizeRepository(report.repository) !== wanted && report.runId === heldSeq,
    );
  return { latestOfRepository: own?.runId, heldBySibling };
}

/** How many repositories the follow-up's sore spots name are still to report, this one aside. */
export async function awaitedAfter(
  subject: Covered,
  request: BridgeDeploymentRequest,
  reach: Reach,
): Promise<number> {
  if (request.state !== 'successful') return 0;
  const places = await listEntriesOf(subject.soreSpots.map((soreSpot) => soreSpot.id));
  const reported = [
    ...(await freshReports(subject)),
    { repository: request.repository, singleRepository: reach.singleRepository },
  ];
  return awaitedRepositories(places, reported).length;
}

/** The repositories approved places name, each once. */
const namedRepositories = (places: readonly FootprintEntryRow[]): Set<string> =>
  new Set(
    places.flatMap((place) =>
      place.status === 'approved' && place.repository
        ? [normalizeRepository(place.repository) ?? place.repository]
        : [],
    ),
  );

/** The follow-up with the sore spots it is an approved follow-up of; undefined when none. */
async function coveredOf(workItemId: string): Promise<Covered | undefined> {
  const item = await findWorkItem(workItemId);
  if (!item) return undefined;
  const roles = (await listRolesOfWorkItems([workItemId])).filter(
    (role) => role.role === 'follow_up' && role.status === 'approved',
  );
  if (roles.length === 0) return undefined;
  return { item, soreSpots: await findSoreSpots([...new Set(roles.map((r) => r.soreSpotId))]) };
}

/** How many repositories this follow-up's sore spots name that have no fresh standing report. */
async function stillAwaited(subject: Covered): Promise<number> {
  const places = await listEntriesOf(subject.soreSpots.map((soreSpot) => soreSpot.id));
  if (namedRepositories(places).size <= 1) return 0;
  return awaitedRepositories(places, await freshReports(subject)).length;
}

const awaitedLine = (awaiting: number): string =>
  awaiting === 1
    ? 'another repository its sore spot names has no report'
    : `${awaiting} other repositories its sore spot names have no report`;

/**
 * Judged again once the follow-up is Done: a pipeline's success resting on a report from more
 * than 7 days before Done no longer covers its repository. It is recorded as partial
 * ("unclear"), naming no repository, and heals nothing. True when it was.
 */
export async function recheckCoverageAtDone(workItemId: string): Promise<boolean> {
  const subject = await coveredOf(workItemId);
  if (!subject || subject.item.statusCategory !== 'done' || !subject.item.doneAt) return false;
  const [latest] = await latestEvidence([workItemId]);
  if (latest?.kind !== 'E6' || latest.state !== 'successful') return false;
  const awaiting = await stillAwaited(subject);
  if (awaiting === 0) return false;
  await recordEvidence({
    workItemId,
    kind: 'E6',
    state: 'unclear',
    readHow: `${latest.readHow ?? 'A pipeline’s report'}; ${awaitedLine(awaiting)} within 7 days of Done, so it heals nothing yet`,
    deploymentSeq: latest.deploymentSeq,
    world: subject.item.world,
  });
  return true;
}

/**
 * The follow-ups whose sore spots name more than one repository, not all of which have a
 * standing report. Jira's deployment search cannot say which repository deployed, so it heals
 * none of these.
 */
export async function awaitingRepositories(workItemIds: readonly string[]): Promise<Set<string>> {
  const awaiting = new Set<string>();
  for (const id of workItemIds) {
    const subject = await coveredOf(id);
    if (subject && (await stillAwaited(subject)) > 0) awaiting.add(id);
  }
  return awaiting;
}

/** This pipeline's own report of the run a rollback names, as its decision kept it. */
export async function earlierReport(
  subject: Covered,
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
  subject: Covered,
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
