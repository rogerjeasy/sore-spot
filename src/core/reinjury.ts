/**
 * Did the fix hold? A healed sore spot is re-injured when a later incident's sore spot shares
 * an approved place with it, and the later incident happened after the earlier one healed.
 * It is the repeats rule, narrowed by time. Computed on reading, never stored, and it never
 * reopens the healed sore spot: the new incident has its own.
 */
import { DAY_MS } from '../shared/domain';
import type { SoreSpotState } from '../shared/domain';
import type { Repeat } from './repeats';

export interface HealSubject {
  id: string;
  occurredAt: string;
  state: SoreSpotState;
  /** When it entered its state: for a healed sore spot, when it healed. */
  stateAt: string;
}

export interface Reinjury {
  earlierId: string;
  laterId: string;
  /** Whole days from the healing to the later incident. */
  daysAfterHealing: number;
  paths: string[];
}

const time = (iso: string): number => new Date(iso).getTime();

/** The repeats in which the earlier sore spot had healed before the later incident. */
export function findReinjuries(
  repeats: readonly Repeat[],
  subjects: readonly HealSubject[],
): Reinjury[] {
  const byId = new Map(subjects.map((subject) => [subject.id, subject]));
  return repeats.flatMap((repeat) => {
    const earlier = byId.get(repeat.earlierId);
    const later = byId.get(repeat.laterId);
    if (!earlier || !later || earlier.state !== 'healed') return [];
    const gap = time(later.occurredAt) - time(earlier.stateAt);
    if (gap <= 0) return [];
    return [
      {
        earlierId: repeat.earlierId,
        laterId: repeat.laterId,
        daysAfterHealing: Math.floor(gap / DAY_MS),
        paths: repeat.paths,
      },
    ];
  });
}

/** The first re-injury of each healed sore spot, by its id. */
export function firstReinjuryOf(reinjuries: readonly Reinjury[]): Map<string, Reinjury> {
  const first = new Map<string, Reinjury>();
  for (const reinjury of reinjuries) {
    const known = first.get(reinjury.earlierId);
    if (!known || reinjury.daysAfterHealing < known.daysAfterHealing) {
      first.set(reinjury.earlierId, reinjury);
    }
  }
  return first;
}

export interface Held {
  /** Healed long enough ago to say, and not re-injured since. */
  held: number;
  /** Healed long enough ago to say. */
  of: number;
  /** How long ago a healing must be to be counted. */
  afterDays: number;
}

/** Of the sore spots healed at least this many days ago, how many have not been re-injured. */
export function countHeld(
  subjects: readonly HealSubject[],
  reinjuries: readonly Reinjury[],
  now: Date,
  afterDays = 30,
): Held {
  const injured = new Set(reinjuries.map((reinjury) => reinjury.earlierId));
  const settled = subjects.filter(
    (subject) =>
      subject.state === 'healed' && now.getTime() - time(subject.stateAt) >= afterDays * DAY_MS,
  );
  return {
    held: settled.filter((subject) => !injured.has(subject.id)).length,
    of: settled.length,
    afterDays,
  };
}
