/**
 * What changed since Sore Spot was installed, for whoever asks whether it is worth keeping:
 * follow-ups shipped, how long from incident to production, sore spots healed and work told to
 * go ahead. Counted from Sore Spot's own records only; nothing is estimated.
 */

export interface ShippedFollowUp {
  followUpId: string;
  /** When its incident happened: the earliest, if it answers more than one. */
  incidentAt?: string;
  /** When it first reached production. */
  deployedAt: string;
}

export interface ReleasedEntry {
  workItemId: string;
  followUpId: string;
  ref: string;
  at: string;
}

export interface SinceInstallInput {
  installedAt: string;
  shipped: readonly ShippedFollowUp[];
  /** When each sore spot now healed healed. */
  healedAt: readonly string[];
  /** Work let off a follow-up's waiting list. */
  released: readonly ReleasedEntry[];
}

export interface SinceInstall {
  since: string;
  shipped: number;
  /** Whole days, from incident to production, the middle of those shipped; none when none did. */
  medianDays?: number;
  healed: number;
  toldToGoAhead: number;
}

const DAY_MS = 86_400_000;

function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2
      ? (sorted[middle] ?? 0)
      : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  return Math.round(value);
}

const after = (since: string) => (iso: string) => iso >= since;

export function sinceInstall(input: SinceInstallInput): SinceInstall {
  const isAfter = after(input.installedAt);
  const shipped = input.shipped.filter((each) => isAfter(each.deployedAt));
  const shippedIds = new Set(shipped.map((each) => each.followUpId));
  const days = shipped.flatMap((each) =>
    each.incidentAt
      ? [Math.max(0, (Date.parse(each.deployedAt) - Date.parse(each.incidentAt)) / DAY_MS)]
      : [],
  );
  // Told to go ahead: let off the list by a follow-up that shipped, not by its own ending.
  const told = input.released.filter(
    (entry) =>
      isAfter(entry.at) && !entry.ref.startsWith('ended:') && shippedIds.has(entry.followUpId),
  );
  const medianDays = median(days);
  return {
    since: input.installedAt,
    shipped: shipped.length,
    ...(medianDays === undefined ? {} : { medianDays }),
    healed: input.healedAt.filter(isAfter).length,
    toldToGoAhead: new Set(told.map((entry) => entry.workItemId)).size,
  };
}
