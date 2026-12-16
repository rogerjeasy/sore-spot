/**
 * After a healing: which healed sore spots a check still names on the places it touched, so
 * that whoever is asked to do the cleanup sees that the fix shipped. Read from state on every
 * check, never stored, and it sets nothing. A rollback reopens the sore spot by the lifecycle
 * rule; from then on it is open, not healed, and its card speaks instead.
 */
import type { SoreSpotState } from '../shared/domain';
import { DAY_MS, MAX_CARDS } from '../shared/domain';
import type { FollowUpVerdict } from './lifecycle';

/**
 * A healing this recent is evaluated again every day by the sweep, so a rollback or a reopened
 * follow-up whose event was missed is caught within a day. A check names a healing only inside
 * the same window: it never states a healing that nobody is still checking.
 */
export const RECENT_HEALING_DAYS = 180;

export interface HealedSubject {
  id: string;
  state: SoreSpotState;
  /** When it entered its state: for a healed sore spot, when it healed. */
  stateAt: string;
  /** Its follow-ups' verdicts, as the rule reads them now. */
  verdicts: readonly FollowUpVerdict[];
}

/** A sore spot still speaking on the same places: open, proposed or accepted. */
export interface LiveSubject {
  occurredAt: string;
}

const time = (iso: string): number => new Date(iso).getTime();

/** Healed within the window. A healing dated in the future is not trusted. */
export function isRecentHealing(subject: Pick<HealedSubject, 'state' | 'stateAt'>, now: Date) {
  if (subject.state !== 'healed') return false;
  const age = now.getTime() - time(subject.stateAt);
  return age >= 0 && age <= RECENT_HEALING_DAYS * DAY_MS;
}

/**
 * Named, newest healing first, at most as many as a check shows cards. Not named:
 * - a healing whose follow-up has a rollback on record, even before the sore spot is evaluated
 *   again: the note never outlives the deployment it rests on;
 * - a healing followed by a later incident that left a live sore spot on the same places: the
 *   cure did not hold here, and the new card says so.
 */
export function healingsToName(
  healed: readonly HealedSubject[],
  live: readonly LiveSubject[],
  now: Date,
): string[] {
  return healed
    .filter((subject) => isRecentHealing(subject, now))
    .filter((subject) => !subject.verdicts.includes('rolled_back'))
    .filter((subject) => !live.some((later) => time(later.occurredAt) > time(subject.stateAt)))
    .sort((a, b) => time(b.stateAt) - time(a.stateAt))
    .slice(0, MAX_CARDS)
    .map((subject) => subject.id);
}

/**
 * The follow-ups that counted, oldest first, so the last is the one whose finish completed the
 * healing. One with no known time is taken as the earliest; equal times keep their order.
 */
export function inCompletionOrder<T extends { at?: string }>(followUps: readonly T[]): T[] {
  const when = (followUp: T): number => {
    const at = followUp.at === undefined ? Number.NaN : time(followUp.at);
    return Number.isNaN(at) ? Number.NEGATIVE_INFINITY : at;
  };
  return [...followUps].sort((a, b) => (when(a) === when(b) ? 0 : when(a) < when(b) ? -1 : 1));
}
