/**
 * A sample world loaded before its status kept the replay clock (see shared/replay.ts) still
 * has its dates moved. The shift is worked out again from what is stored: the stored date of
 * its earliest incident against the story's own day, which the loader moved by whole days. The
 * load time, when the status was last written, is the line between story dates and live ones.
 */
import { DAY_MS } from '../../shared/domain';
import type { ReplayClock } from '../../shared/replay';

const NOON = 'T12:00:00.000Z';
const storyTime = (day: string): number => new Date(`${day}${NOON}`).getTime();
const time = (iso: string): number => new Date(iso).getTime();
/** The loader moves a story day to noon plus whole days: a stored date within this is exact. */
const EXACT_MS = 60_000;

export interface StoredWorld {
  /** The story's last day, as the loader read it. */
  storyToday: string;
  /** The story's incident days, as written in the world. */
  storyDays: readonly string[];
  /** The incident dates stored for the loaded sore spots, moved. */
  storedDates: readonly string[];
  /** When the status was written ready: after every story date, before every live event. */
  loadedAt?: string;
}

/** The shift as the load time alone gives it: right, or one day more, when the load crossed noon. */
const roughShift = (storyToday: string, loadedAt: string): number =>
  Math.floor((time(loadedAt) - storyTime(storyToday)) / DAY_MS);

/** The shift from the earliest stored incident, when it is a whole number of days. */
function exactShift(world: StoredWorld): number | undefined {
  const stored = world.storedDates.map(time).filter((value) => !Number.isNaN(value));
  if (stored.length === 0 || world.storyDays.length === 0) return undefined;
  const days = (Math.min(...stored) - Math.min(...world.storyDays.map(storyTime))) / DAY_MS;
  const whole = Math.round(days);
  return Math.abs(days - whole) * DAY_MS <= EXACT_MS ? whole : undefined;
}

/**
 * The replay clock of a loaded world that has none stored. Without a load time nothing can
 * be inferred. The stored incidents decide the shift when they agree with the load time; else
 * the load time decides it, to within the day.
 */
export function inferReplayClock(world: StoredWorld): ReplayClock | undefined {
  if (!world.loadedAt || Number.isNaN(time(world.loadedAt))) return undefined;
  const rough = roughShift(world.storyToday, world.loadedAt);
  const exact = exactShift(world);
  const agrees = exact !== undefined && exact <= rough + 1 && exact >= rough - 1;
  return { shiftDays: agrees ? exact : rough, loadedAt: world.loadedAt };
}
