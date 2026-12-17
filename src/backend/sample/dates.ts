/** Story dates. The loader moves the story so that its last day is today. */
import { DAY_MS } from '../../shared/domain';
import type { ReplayClock } from '../../shared/replay';

const NOON = 'T12:00:00.000Z';
const toTime = (day: string): number => new Date(`${day}${NOON}`).getTime();

export interface StoryClock {
  /** A story day, moved, as an ISO timestamp. */
  at(day: string, minutesLater?: number): string;
  /** How far the story was moved, so that a screen can say each date as it was. */
  replay: ReplayClock;
}

export function createStoryClock(storyToday: string, now = new Date()): StoryClock {
  // Whole days, so that "open 173 days" in the story stays 173 days on screen.
  const shiftDays = Math.floor((now.getTime() - toTime(storyToday)) / DAY_MS);
  const shift = shiftDays * DAY_MS;
  const latest = now.getTime() - 60_000;
  return {
    at: (day, minutesLater = 0) =>
      new Date(Math.min(latest, toTime(day) + shift + minutesLater * 60_000)).toISOString(),
    replay: { shiftDays, loadedAt: now.toISOString() },
  };
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** A story day as written in a description, such as "12 February 2020". It is never moved. */
export function longDate(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return `${date} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}
