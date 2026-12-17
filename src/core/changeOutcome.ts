/**
 * How a change record ended, and whether it binds to a sore spot: the rules that decide whether
 * a finished change to production may heal (core/changeRecords.ts). Only a completed change,
 * created by an integration, for the repositories the sore spot's approved places name, does.
 * Everything else that reached production is "unclear": its owner confirms the fix is live.
 */
import type { ChangeRecordFact, ReadChange } from './changeRecords';
import { repositoryKeysOf } from './matcher';
import { normalizeRepository } from './paths';
import type { PlaceRepository } from './pipelineReport';

/** A change record is finished when its status is done, or Jira holds a resolution. */
export const isFinished = (change: ChangeRecordFact): boolean =>
  change.statusCategory === 'done' || change.resolved;

/**
 * How a finished change ended. "completed": its resolution, or with none its status, is Done,
 * Completed, Implemented or Fixed. "not_deployed": Declined, Cancelled, Rejected, Failed, Won't
 * Do or Duplicate, in either. "unknown": any other name, or none read. "open": not finished.
 */
export type ChangeOutcome = 'completed' | 'not_deployed' | 'unknown' | 'open';

const COMPLETED = new Set(['done', 'completed', 'complete', 'implemented', 'fixed']);
const NOT_DEPLOYED = new Set([
  'declined',
  'cancelled',
  'canceled',
  'rejected',
  'failed',
  "won't do",
  'wont do',
  'duplicate',
]);

const outcomeName = (name: string | undefined): string =>
  (name ?? '').trim().toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ');

export function changeOutcome(change: ChangeRecordFact): ChangeOutcome {
  if (!isFinished(change)) return 'open';
  const resolution = outcomeName(change.resolution);
  const status = outcomeName(change.status);
  if (NOT_DEPLOYED.has(resolution) || NOT_DEPLOYED.has(status)) return 'not_deployed';
  if (resolution) return COMPLETED.has(resolution) ? 'completed' : 'unknown';
  if (change.resolved) return 'unknown';
  return COMPLETED.has(status) ? 'completed' : 'unknown';
}

/** Why a change to production heals nothing on its own; its owner confirms the fix is live. */
export type UnclearChange =
  /** Its outcome is not one known to have deployed: the resolution or status as written. */
  | { why: 'outcome'; outcome?: string }
  /** Not made by the deployments integration or an app, or Jira does not say who made it. */
  | { why: 'creator' }
  /** A sore spot it follows up names no repository, or names others than the change's. */
  | { why: 'repository'; named: 'none' | 'other' }
  /** The sore spot's places name more repositories, with no finished change from these. */
  | { why: 'partial'; missing: string[] };

/** A change names a place's repository: in full, or by its name alone, any case. */
function namesRepository(place: string, changeRepository: string): boolean {
  const named = normalizeRepository(changeRepository);
  if (!named) return false;
  return (
    repositoryKeysOf(place).includes(named) ||
    repositoryKeysOf(named).includes(normalizeRepository(place) ?? '')
  );
}

/** The approved places that name a repository, for one sore spot. */
const namedRepositories = (places: readonly PlaceRepository[]): string[] =>
  places.flatMap((place) =>
    place.status === 'approved' && place.repository ? [place.repository] : [],
  );

/**
 * Whether a change binds to the follow-up's sore spots, as a pipeline's report does
 * (core/pipelineReport.ts): every sore spot must name a repository, and the change's must be one
 * of them. Then every repository they name needs a finished change of its own (`covered`).
 */
function repositoryBinding(
  change: ReadChange,
  bySoreSpot: readonly (readonly PlaceRepository[])[],
  covered: readonly ReadChange[],
): UnclearChange | undefined {
  const named = bySoreSpot.map(namedRepositories);
  if (named.length === 0 || named.some((each) => each.length === 0))
    return { why: 'repository', named: 'none' };
  const repository = change.deployment.repository;
  if (named.some((each) => !each.some((place) => namesRepository(place, repository))))
    return { why: 'repository', named: 'other' };
  const missing = [...new Set(named.flat())].filter(
    (place) => !covered.some((each) => namesRepository(place, each.deployment.repository)),
  );
  return missing.length > 0 ? { why: 'partial', missing } : undefined;
}

/** Why a finished change to production cannot heal on its own; undefined when it may. */
export function unclearProduction(
  change: ReadChange,
  bySoreSpot: readonly (readonly PlaceRepository[])[],
  production: readonly ReadChange[],
): UnclearChange | undefined {
  if (changeOutcome(change) !== 'completed')
    return { why: 'outcome', outcome: change.resolution ?? change.status };
  if (change.madeBy !== 'app') return { why: 'creator' };
  const covered = production.filter(
    (each) => changeOutcome(each) === 'completed' && each.madeBy === 'app',
  );
  return repositoryBinding(change, bySoreSpot, covered);
}
