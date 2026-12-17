/**
 * How a change record ended, and whether it binds to a sore spot: the rules that decide whether
 * a finished change to production may heal (core/changeRecords.ts). Only a completed change,
 * created by an integration, for the repositories the sore spot's approved places name, does.
 * Everything else that reached production is "unclear": its owner confirms the fix is live.
 */
import type { ChangeRecordFact, ReadChange } from './changeRecords';
import { daysDeployedBeforeDone } from './lifecycle';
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
  /**
   * After it was made, an account that is not an app changed its summary, description or links
   * (what names its repository and its work), or its history could not be read.
   */
  | { why: 'edited' }
  /**
   * A sore spot it follows up names no repository; names others than the change's; or the
   * change or the place names its repository by name alone, which binds to no owner.
   */
  | { why: 'repository'; named: 'none' | 'other' | 'name_only' }
  /**
   * The sore spot's places name more repositories, with no finished change from these.
   * `hidden`: how many more are awaited that the words may not name (another sore spot's).
   */
  | { why: 'partial'; missing: string[]; hidden?: number };

/**
 * How a change's repository matches a place's. "full": both name the owner and the name, and
 * they agree. "name_only": the names agree, but one side gives no owner, so it could be anyone's
 * repository of that name. "none": they differ.
 */
type RepositoryMatch = 'full' | 'name_only' | 'none';

const nameOf = (repository: string): string => repository.split('/').pop() ?? repository;

function repositoryMatch(place: string, changeRepository: string): RepositoryMatch {
  const wanted = normalizeRepository(place);
  const named = normalizeRepository(changeRepository);
  if (!wanted || !named) return 'none';
  if (wanted.includes('/') && named.includes('/')) return wanted === named ? 'full' : 'none';
  return nameOf(wanted) === nameOf(named) ? 'name_only' : 'none';
}

/** The approved places that name a repository, for one sore spot. */
const namedRepositories = (places: readonly PlaceRepository[]): string[] =>
  places.flatMap((place) =>
    place.status === 'approved' && place.repository ? [place.repository] : [],
  );

/** The best match of a change against one sore spot's places. */
function bestMatch(places: readonly string[], changeRepository: string): RepositoryMatch {
  const matches = places.map((place) => repositoryMatch(place, changeRepository));
  if (matches.includes('full')) return 'full';
  return matches.includes('name_only') ? 'name_only' : 'none';
}

/**
 * Whether a change binds to the follow-up's sore spots, as a pipeline's report does
 * (core/pipelineReport.ts): every sore spot must name a repository, and the change's must be one
 * of them, owner and name. Then every repository they name needs a finished change of its own
 * (`covered`).
 */
function repositoryBinding(
  change: ReadChange,
  bySoreSpot: readonly (readonly PlaceRepository[])[],
  covered: readonly ReadChange[],
): UnclearChange | undefined {
  const named = bySoreSpot.map(namedRepositories);
  if (named.length === 0 || named.some((each) => each.length === 0))
    return { why: 'repository', named: 'none' };
  const matches = named.map((places) => bestMatch(places, change.deployment.repository));
  if (matches.includes('none')) return { why: 'repository', named: 'other' };
  if (matches.includes('name_only')) return { why: 'repository', named: 'name_only' };
  const missing = [...new Set(named.flat())].filter(
    (place) =>
      !covered.some((each) => repositoryMatch(place, each.deployment.repository) === 'full'),
  );
  return missing.length > 0 ? { why: 'partial', missing } : undefined;
}

/**
 * After a reopening only a change known to have finished since then counts: one with no date
 * may be from before it.
 */
export const finishedSinceReopening = (
  change: Pick<ChangeRecordFact, 'resolvedAt'>,
  reopenedAt?: string,
): boolean =>
  !reopenedAt ||
  (change.resolvedAt !== undefined && Date.parse(change.resolvedAt) > Date.parse(reopenedAt));

/** When the follow-up was done and last reopened: what a change must come after. */
export interface ChangeTiming {
  doneAt?: string;
  reopenedAt?: string;
}

/** Made by an integration, and not edited since by an account that is not an app. */
const madeByIntegration = (change: ReadChange): boolean =>
  change.madeBy === 'app' && change.editedByPerson === false;

/**
 * A change that may stand for its repository beside the one that decides: completed, made by an
 * integration, dated, finished after any reopening and not long before Done.
 */
function covers(change: ReadChange, timing: ChangeTiming): boolean {
  if (changeOutcome(change) !== 'completed' || !madeByIntegration(change)) return false;
  const at = change.resolvedAt;
  if (!at || Number.isNaN(Date.parse(at))) return false;
  if (timing.reopenedAt && !(Date.parse(at) > Date.parse(timing.reopenedAt))) return false;
  return daysDeployedBeforeDone(at, timing.doneAt) === undefined;
}

/**
 * Why a finished change to production cannot heal on its own; undefined when it may. The change
 * that decides is dated and held to the reopening and Done rules where it is recorded; the
 * others stand for their repositories only when they pass those rules here.
 */
export function unclearProduction(
  change: ReadChange,
  bySoreSpot: readonly (readonly PlaceRepository[])[],
  production: readonly ReadChange[],
  timing: ChangeTiming = {},
): UnclearChange | undefined {
  if (changeOutcome(change) !== 'completed')
    return { why: 'outcome', outcome: change.resolution ?? change.status };
  if (change.madeBy !== 'app') return { why: 'creator' };
  if (change.editedByPerson !== false) return { why: 'edited' };
  const others = production.filter((each) => each !== change && covers(each, timing));
  return repositoryBinding(change, bySoreSpot, [change, ...others]);
}
