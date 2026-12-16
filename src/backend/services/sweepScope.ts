/**
 * Which healed sore spots the daily sweep evaluates again. A healing rests on Jira events;
 * if the event that reopened a follow-up was missed, only a fresh evaluation notices. Every
 * healed sore spot would cost a Jira read per follow-up each day, so the sweep takes those
 * healed recently, and older ones whose follow-ups the records say changed since.
 * Plain rules over rows: no platform imports.
 */
// Healed within RECENT_HEALING_DAYS, a sore spot is evaluated every day; a check names it too.
import { RECENT_HEALING_DAYS } from '../../core/healed';
import type { SoreSpotWithState, WorkItemRow, WorkRoleRow } from '../store/rows';

/** At most this many healed sore spots a day, newest healing first. */
export const MAX_HEALED_PER_SWEEP = 200;

const DAY_MS = 24 * 60 * 60 * 1000;

type Healed = Pick<SoreSpotWithState, 'id' | 'stateAt'>;
type Role = Pick<WorkRoleRow, 'soreSpotId' | 'workItemId' | 'role' | 'status' | 'createdAt'>;
type Item = Pick<WorkItemRow, 'id' | 'statusCategory' | 'doneAt'>;

/**
 * Since it healed: a follow-up was added, or Sore Spot's copy of one says it is no longer
 * done, or it was done again later. Any of them can mean the healing no longer holds.
 */
function changedSince(healedAt: string, roles: readonly Role[], items: Map<string, Item>) {
  return roles.some((role) => {
    if (role.role !== 'follow_up') return false;
    if (role.createdAt > healedAt) return true;
    if (role.status !== 'approved') return false;
    const item = items.get(role.workItemId);
    return item !== undefined && (item.statusCategory !== 'done' || (item.doneAt ?? '') > healedAt);
  });
}

export function healedToRecheck(
  healed: readonly Healed[],
  roles: readonly Role[],
  items: readonly Item[],
  now: Date,
): string[] {
  const since = new Date(now.getTime() - RECENT_HEALING_DAYS * DAY_MS).toISOString();
  const itemById = new Map(items.map((item) => [item.id, item]));
  const rolesOf = (id: string) => roles.filter((role) => role.soreSpotId === id);
  return [...healed]
    .sort((a, b) => b.stateAt.localeCompare(a.stateAt))
    .filter(
      (soreSpot) =>
        soreSpot.stateAt >= since || changedSince(soreSpot.stateAt, rolesOf(soreSpot.id), itemById),
    )
    .slice(0, MAX_HEALED_PER_SWEEP)
    .map((soreSpot) => soreSpot.id);
}
