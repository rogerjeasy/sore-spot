/**
 * Hits from history: which past commits hit which sore spots. A commit hits a sore spot when it
 * changed a file among the sore spot's approved or proposed places, in the repository the
 * places name (or a place that names none), while the sore spot was open: after its incident,
 * and before Sore Spot first saw a change hit it live, so a pull request checked since is never
 * counted twice. One commit hits one sore spot once, however many of its files it changed.
 */
import type { HistoryChange } from '../shared/bridge/historyHits';
import { MAX_HISTORY_DAYS } from '../shared/bridge/historyHits';
import { DAY_MS } from '../shared/domain';
import { normalizePath } from './paths';
import { sameRepository } from './pipelineReport';

export interface HitPlace {
  id: string;
  soreSpotId: string;
  kind: string;
  status: string;
  repository?: string;
  path?: string;
}

export interface HitSoreSpot {
  id: string;
  /** When its incident happened: a commit before it hit nothing yet. */
  occurredAt: string;
}

export interface PlannedHit {
  soreSpotId: string;
  /** One commit is one change: the same commit sent again is the same hit. */
  changeKey: string;
  /** The Action's hash of the author. The site's secret is added before it is kept. */
  author: string;
  at: string;
  entryId: string;
  place: string;
}

export interface HitPlan {
  hits: PlannedHit[];
  /** Commits that hit nothing. */
  ignored: number;
}

export interface HitInput {
  changes: readonly HistoryChange[];
  repository: string;
  /** Signed by a pairing for exactly this repository: only then does a name alone match. */
  singleRepository: boolean;
  soreSpots: readonly HitSoreSpot[];
  places: readonly HitPlace[];
  /** Per sore spot, the first time a change hit it live (not from history). */
  firstLiveHit: ReadonlyMap<string, string>;
  now: Date;
}

/** A past commit's change key: the commit itself, whatever repository or run sent it. */
export const historyChangeKey = (sha: string): string => `commit:${sha}`;

const COUNTED = new Set(['approved', 'proposed']);

/** The places a commit can hit, by path: files only, approved or proposed, in this repository. */
function placesByPath(
  places: readonly HitPlace[],
  repository: string,
  singleRepository: boolean,
): Map<string, HitPlace[]> {
  const byPath = new Map<string, HitPlace[]>();
  for (const place of places) {
    if (place.kind !== 'file' || !COUNTED.has(place.status) || !place.path) continue;
    if (place.repository && !sameRepository(place.repository, repository, singleRepository))
      continue;
    const path = normalizePath(place.path);
    byPath.set(path, [...(byPath.get(path) ?? []), place]);
  }
  return byPath;
}

const time = (iso: string): number => new Date(iso).getTime();

/** The window a commit's time must fall in: not in the future, not older than the Action reads. */
function inReach(at: string, now: Date): boolean {
  const when = time(at);
  return when <= now.getTime() + DAY_MS && when >= now.getTime() - MAX_HISTORY_DAYS * DAY_MS;
}

/** The sore spots one commit hit, each once, through the first of its files that holds it. */
function hitsOf(
  change: HistoryChange,
  byPath: ReadonlyMap<string, readonly HitPlace[]>,
  opened: (soreSpotId: string, at: string) => boolean,
): PlannedHit[] {
  const hit = new Map<string, PlannedHit>();
  const places = change.paths.flatMap((path) =>
    (byPath.get(normalizePath(path)) ?? []).map((place) => ({ place, path: normalizePath(path) })),
  );
  for (const { place, path } of places) {
    if (hit.has(place.soreSpotId) || !opened(place.soreSpotId, change.at)) continue;
    hit.set(place.soreSpotId, {
      soreSpotId: place.soreSpotId,
      changeKey: historyChangeKey(change.sha),
      author: change.author,
      at: change.at,
      entryId: place.id,
      place: path,
    });
  }
  return [...hit.values()];
}

export function planHistoryHits(input: HitInput): HitPlan {
  const byPath = placesByPath(input.places, input.repository, input.singleRepository);
  const soreSpots = new Map(input.soreSpots.map((soreSpot) => [soreSpot.id, soreSpot]));
  const opened = (soreSpotId: string, at: string): boolean => {
    const soreSpot = soreSpots.get(soreSpotId);
    const live = input.firstLiveHit.get(soreSpotId);
    if (!soreSpot || time(at) < time(soreSpot.occurredAt)) return false;
    return !live || time(at) < time(live);
  };
  const hits: PlannedHit[] = [];
  let ignored = 0;
  for (const change of input.changes) {
    const found = inReach(change.at, input.now) ? hitsOf(change, byPath, opened) : [];
    if (found.length === 0) ignored += 1;
    hits.push(...found);
  }
  return { hits, ignored };
}
