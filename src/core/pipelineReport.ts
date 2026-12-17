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

/** The same report again, such as a retried run: recorded once. */
export const isSameReport = (held: HeldReport | undefined, request: BridgeDeploymentRequest) =>
  held?.kind === 'E6' && held.state === request.state && held.deploymentSeq === sequenceOf(request);

/** A place's repository names the one reported: in full, or by its name alone. */
export function sameRepository(place: string, reported: string): boolean {
  const wanted = normalizeRepository(place);
  if (!wanted) return false;
  // A place named by its name alone ("billing") is the repository of that name.
  if (wanted.includes('/')) return wanted === normalizeRepository(reported);
  return repositoryKeysOf(reported).includes(wanted);
}

/**
 * Whose code a sore spot names. "other": its approved places name repositories, and not this
 * one, so this repository's pipeline cannot say the fix shipped. "none": it names no
 * repository, and the report is taken, with its repository kept in the history.
 */
export function repositoryVerdict(
  places: readonly PlaceRepository[],
  reported: string,
): 'same' | 'none' | 'other' {
  const named = places.filter((place) => place.status === 'approved' && place.repository);
  if (named.length === 0) return 'none';
  return named.some((place) => sameRepository(place.repository ?? '', reported)) ? 'same' : 'other';
}

export type RepositoryVerdict = ReturnType<typeof repositoryVerdict>;

/** Who sent a report, as far as its reach goes. */
export interface Reach {
  /** A pairing bound to one repository (or a workspace), not the site-wide secret. */
  scoped: boolean;
  /** A Jira admin let such a pairing heal sore spots whose places name no repository. */
  allowUnnamed: boolean;
}

/**
 * Why a report is refused for the repositories its sore spots name; undefined when it is taken.
 * A sore spot naming another repository refuses every report. One naming none is taken from the
 * site-wide secret, as before scopes; from a scoped pairing only where an admin allowed it, or
 * any paired repository could say the fix shipped.
 */
export function repositoryRefusal(
  verdicts: readonly RepositoryVerdict[],
  reach: Reach,
  repository: string,
): string | undefined {
  if (verdicts.includes('other'))
    return `a sore spot it follows up names another repository than ${repository}, so this pipeline's report was refused`;
  if (verdicts.includes('none') && reach.scoped && !reach.allowUnnamed)
    return `a sore spot it follows up names no repository, so ${repository}'s pipeline cannot say its fix shipped; a Jira admin can allow it in Sore Spot's settings, or the owner can name the repository at review`;
  return undefined;
}

/** What this pipeline itself reported before: kept with its decision in the ledger. */
export interface EarlierReport {
  repository: string;
  runId: number;
}

/**
 * A rollback takes back only a deployment this pipeline reported: the latest evidence must be
 * its own successful report (E6) of that very run, from the same repository. The test
 * pipeline holds hand-made records to the same rule. Undefined when the rollback may go.
 */
export function rollbackRefusal(
  held: HeldReport | undefined,
  earlier: EarlierReport | undefined,
  request: BridgeDeploymentRequest,
): string | undefined {
  const run = request.rollbackOf;
  const heldOurs = held?.kind === 'E6' && held.state === 'successful' && held.deploymentSeq === run;
  const sameRun =
    earlier !== undefined &&
    earlier.runId === run &&
    normalizeRepository(earlier.repository) === normalizeRepository(request.repository);
  const ours = heldOurs && sameRun;
  return ours
    ? undefined
    : `the latest deployment on record is not run ${run} of ${request.repository}, so its rollback was refused`;
}
