/**
 * What a pipeline's report through the bridge may do, as plain rules. A signed report is the
 * word of whoever holds the pairing secret, so it is bound to what it can know: its own
 * repository, its own runs. It never decides a state; the lifecycle rule does, and that rule
 * still needs the follow-up to be done.
 */
import type { BridgeDeploymentRequest } from '../shared/bridge/deployment';
import { repositoryKeysOf } from './matcher';
import { normalizeRepository } from './paths';

/** The latest evidence held for a follow-up. */
export interface HeldReport {
  kind: string;
  state: string;
  deploymentSeq?: number;
}

/** A place of a sore spot, as far as its repository goes. */
export interface PlaceRepository {
  repository?: string;
  status: string;
}

/** The deployment a report is about: its own run, or for a rollback the run it takes back. */
export const sequenceOf = (request: BridgeDeploymentRequest): number =>
  request.state === 'rolled_back' ? (request.rollbackOf ?? 0) : request.pipeline.runId;

/** The same report again, such as a retried run, a partial one included: recorded once. */
export const isSameReport = (held: HeldReport | undefined, request: BridgeDeploymentRequest) =>
  held?.kind === 'E6' &&
  (held.state === request.state || (held.state === 'unclear' && request.state === 'successful')) &&
  held.deploymentSeq === sequenceOf(request);

/**
 * A place's repository names the one reported: in full, or by its name alone. A name alone
 * ("puppet") says nothing of its owner, so anyone's "puppet" would match it: it is taken only
 * from a pairing scoped to that one repository, which an admin named in full. A workspace
 * pairing or the site-wide secret speaks for many repositories, and never matches it.
 */
export function sameRepository(
  place: string,
  reported: string,
  singleRepository: boolean,
): boolean {
  const wanted = normalizeRepository(place);
  if (!wanted) return false;
  if (wanted.includes('/')) return wanted === normalizeRepository(reported);
  return singleRepository && repositoryKeysOf(reported).includes(wanted);
}

/**
 * Whose code a sore spot names. "other": its approved places name repositories, and not this
 * one, so this repository's pipeline cannot say the fix shipped. "none": it names no
 * repository, and the report is taken, with its repository kept in the history.
 * singleRepository: the request was signed by a pairing for exactly the repository it names.
 */
export function repositoryVerdict(
  places: readonly PlaceRepository[],
  reported: string,
  singleRepository: boolean,
): 'same' | 'none' | 'other' {
  const named = places.filter((place) => place.status === 'approved' && place.repository);
  if (named.length === 0) return 'none';
  const same = named.some((place) =>
    sameRepository(place.repository ?? '', reported, singleRepository),
  );
  return same ? 'same' : 'other';
}

export type RepositoryVerdict = ReturnType<typeof repositoryVerdict>;

/** A repository that reported a deployment, and whether its pairing was for it alone. */
export interface ReportedRepository {
  repository: string;
  singleRepository: boolean;
}

/**
 * The repositories a follow-up's sore spots name that have not reported a deployment still
 * standing. A sore spot whose files span two repositories heals only when each has reported:
 * until then what arrived is partial evidence, and heals nothing.
 */
export function awaitedRepositories(
  places: readonly PlaceRepository[],
  reported: readonly ReportedRepository[],
): string[] {
  const named = places.flatMap((place) =>
    place.status === 'approved' && place.repository ? [place.repository] : [],
  );
  const awaited = named.filter(
    (place) =>
      !reported.some((each) => sameRepository(place, each.repository, each.singleRepository)),
  );
  return [...new Set(awaited.map((place) => normalizeRepository(place) ?? place))];
}

/** Who sent a report, as far as its reach goes. */
export interface Reach {
  /** A Jira admin let a pipeline heal sore spots whose places name no repository. */
  allowUnnamed: boolean;
  /** Signed by a pairing for exactly the repository it names (sameRepository). */
  singleRepository: boolean;
}

/**
 * Why a report is refused for the repositories its sore spots name; undefined when it is taken.
 * A sore spot naming another repository refuses every report. One naming none is taken only
 * where an admin allowed it, or any paired repository could say the fix shipped. The site-wide
 * secret is held to the same rule: every repository that holds it could send the report.
 */
export function repositoryRefusal(
  verdicts: readonly RepositoryVerdict[],
  reach: Reach,
  repository: string,
): string | undefined {
  if (verdicts.includes('other'))
    return `a sore spot it follows up names another repository than ${repository}, so this pipeline's report was refused`;
  if (verdicts.includes('none') && !reach.allowUnnamed)
    return `a sore spot it follows up names no repository, so ${repository}'s pipeline cannot say its fix shipped; a Jira admin can allow it in Sore Spot's settings, or the owner can name the repository at review`;
  return undefined;
}

/** What this pipeline itself reported before: kept with its decision in the ledger. */
export interface EarlierReport {
  repository: string;
  runId: number;
}

/**
 * Where a sore spot spans repositories: the run this repository's latest standing report is
 * of, and whether the evidence on record is another of its repositories' standing report.
 */
export interface SiblingReports {
  latestOfRepository?: number;
  heldBySibling: boolean;
}

/** A pipeline's own report on record, successful or partial ("unclear"). */
const isStandingReport = (held: HeldReport | undefined): boolean =>
  held?.kind === 'E6' && (held.state === 'successful' || held.state === 'unclear');

/** This pipeline reported that very run, from the same repository. */
const isSameRun = (earlier: EarlierReport | undefined, request: BridgeDeploymentRequest) =>
  earlier !== undefined &&
  earlier.runId === request.rollbackOf &&
  normalizeRepository(earlier.repository) === normalizeRepository(request.repository);

/**
 * A rollback takes back only a deployment this pipeline reported: the latest evidence must be
 * its own report (E6) of that very run, successful or partial, from the same repository. Where
 * the sore spot spans repositories and another of them reported since, the latest evidence is
 * that one's report: the run must then be this repository's latest standing report. The test
 * pipeline holds hand-made records to the same rule. Undefined when the rollback may go.
 */
export function rollbackRefusal(
  held: HeldReport | undefined,
  earlier: EarlierReport | undefined,
  request: BridgeDeploymentRequest,
  siblings: SiblingReports = { heldBySibling: false },
): string | undefined {
  const run = request.rollbackOf;
  const standing = isStandingReport(held);
  const heldOurs = standing && held?.deploymentSeq === run;
  const latestOurs = standing && siblings.heldBySibling && siblings.latestOfRepository === run;
  return (heldOurs || latestOurs) && isSameRun(earlier, request)
    ? undefined
    : `the latest deployment on record is not run ${run} of ${request.repository}, so its rollback was refused`;
}
