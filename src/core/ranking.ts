/**
 * The ranking rule and the label check (architecture, section 9.4).
 * Ranking is a sort, with no score and no weights: incidents that share the follow-up,
 * then incidents of the same kind that came back since it opened, then work waiting, then times run into, then age. Ties go to the older follow-up.
 */

export interface Rankable {
  id: string;
  incidents: number;
  /** Incidents of the same kind that happened after the follow-up was opened. */
  cameBack: number;
  workWaiting: number;
  runInto: number;
  ageDays: number;
  createdAt: string;
}

const RANKING_ORDER: ReadonlyArray<(item: Rankable) => number> = [
  (item) => item.incidents,
  (item) => item.cameBack,
  (item) => item.workWaiting,
  (item) => item.runInto,
  (item) => item.ageDays,
];

function compareRank(a: Rankable, b: Rankable): number {
  for (const measure of RANKING_ORDER) {
    const difference = measure(b) - measure(a);
    if (difference !== 0) return difference;
  }
  return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

/** Orders unfinished follow-ups, most pressure first. Returns a new array. */
export function rankFollowUps<T extends Rankable>(items: readonly T[]): T[] {
  return [...items].sort(compareRank);
}

export interface LabelCheckInput {
  /** 1 is the top of the board. */
  rank: number;
  total: number;
  /** The follow-up's priority, as a position in the site's scale. 0 is the highest. */
  priorityLevel: number;
  scaleSize: number;
}

/**
 * The label check speaks when a follow-up is in the top quarter of the board and its
 * priority is in the lower half of the site's scale. It never changes the priority.
 */
export function labelDisagrees({
  rank,
  total,
  priorityLevel,
  scaleSize,
}: LabelCheckInput): boolean {
  if (total === 0 || scaleSize === 0) return false;
  const inTopQuarter = rank <= Math.max(1, Math.ceil(total / 4));
  const inLowerHalf = priorityLevel >= scaleSize / 2;
  return inTopQuarter && inLowerHalf;
}
