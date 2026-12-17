/** How dates, counts and people are put into words. One place, so every surface agrees. */
import type { ReplayClock } from './replay';
import { realDate } from './replay';
import type { PersonRef } from './views/card';
import type { TargetStatus } from './views/pressure';
import { LATE } from './words';

const DAY_MONTH: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
const FULL: Intl.DateTimeFormatOptions = { ...DAY_MONTH, year: 'numeric' };
const FALLBACK_ZONE = 'UTC';

let zone = FALLBACK_ZONE;
let replay: ReplayClock | undefined;

const isZone = (name: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: name });
    return true;
  } catch {
    return false;
  }
};

/**
 * Sets whose day a date is said in: the reader's time zone on a screen, the site's in
 * the background. An unknown zone falls back to UTC rather than failing a screen.
 */
export function showDatesIn(name: string | undefined): void {
  zone = name && isZone(name) ? name : FALLBACK_ZONE;
}

/** The zone dates are said in now. A screen sends it with every call, so both sides agree. */
export const datesShownIn = (): string => zone;

/**
 * While the server puts a loaded sample world's records into words, a date its story moved is
 * said as the day it was (see replay.ts). Set for one reading, cleared with the clock.
 */
export function sayReplayDates(clock: ReplayClock | undefined): void {
  replay = clock;
}

const inWords = (iso: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: zone }).format(
    new Date(realDate(iso, replay)),
  );

/** "12 June 2026". */
export const formatDate = (iso: string): string => inWords(iso, FULL);

/** "12 June". */
export const formatDayMonth = (iso: string): string => inWords(iso, DAY_MONTH);

/** "12 Jun 2026": a chart axis, where the year must fit beside the day. */
export const formatShortDate = (iso: string): string =>
  inWords(iso, { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * A replayed sample incident keeps its real date in its Jira title: "(real date: 11 February
 * 2019)". Its stored date is moved so that ages read as on the replay day, so a screen that
 * names the date uses the real one, and drops the note from the title beside it.
 */
const REAL_DATE = /\s*\(real date: ([^)]+)\)\s*$/;

export interface DatedIncident {
  title: string;
  occurredAt: string;
}

/** The title without the real-date note, for a place that shows the date beside it. */
export const incidentTitle = (incident: Pick<DatedIncident, 'title'>): string =>
  incident.title.replace(REAL_DATE, '');

/** When an incident happened: the real day for a replayed record, never the moved one. */
export function incidentDate(incident: DatedIncident, short = false): string {
  const real = REAL_DATE.exec(incident.title)?.[1];
  if (real) return real;
  return short ? formatDayMonth(incident.occurredAt) : formatDate(incident.occurredAt);
}

/** "task" or "tasks", for a count shown apart from its word. */
export const wordFor = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  count === 1 ? singular : pluralForm;

/** "1 task", "2 tasks". */
export const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count} ${wordFor(count, singular, pluralForm)}`;

/** "11 times", "once" reads oddly beside numbers, so counts stay numeric. */
export const times = (count: number): string => plural(count, 'time');

/** Who ran into it: "by 6 people and 3 agents", leaving out a side with none. */
export function byWhom(people: number, agents: number): string {
  const sides = [
    people > 0 || agents === 0 ? plural(people, 'person', 'people') : '',
    agents > 0 ? plural(agents, 'agent') : '',
  ].filter(Boolean);
  return `by ${sides.join(' and ')}`;
}

export const days = (count: number): string => plural(count, 'day');

const DAYS_IN_MONTH = 30.44;
const DAYS_IN_YEAR = 365.25;

/** A long stretch in the unit a person would use: "9 months", "5 years". */
export function span(dayCount: number): string {
  const count = Math.max(0, Math.round(dayCount));
  if (count < 60) return plural(Math.max(1, Math.round(count / 7)), 'week');
  if (count < 2 * DAYS_IN_YEAR) return plural(Math.round(count / DAYS_IN_MONTH), 'month');
  return plural(Math.floor(count / DAYS_IN_YEAR), 'year');
}

/**
 * An age, said the same way on every surface, screens and agent text alike: in days for the
 * first 60, then in months, then in whole years from the second year on. "40 days",
 * "11 months", "2 years".
 */
export function age(dayCount: number): string {
  const count = Math.max(0, Math.round(dayCount));
  return count < 60 ? days(count) : span(count);
}

/** How a follow-up's age is said: its age while unfinished; done in Jira, it is not yet deployed. */
export const followUpAge = (line: { ageDays: number; doneInJira?: boolean }): string =>
  line.doneInJira ? 'Done in Jira, not yet deployed' : `Open ${age(line.ageDays)}`;

/**
 * Within its target a promise is counted in weeks: "Week 5 of 8". Once late, it says how far
 * past: "4 weeks past its 8-week target", in days for the first week and months after two.
 * "Week 12 of 8" read as a mistake.
 */
export function lateness(target: TargetStatus): string {
  // Never "Week 9 of 8": the last day within the target is still its last week.
  if (!target.past) return LATE.week(Math.min(target.week, target.weeks), target.weeks);
  const over = target.overDays < 7 ? days(target.overDays) : span(target.overDays);
  return LATE.past(over, target.weeks);
}

/** The target bar's value: "Week 157 of a 4-week target". */
export const targetBarLabel = (target: TargetStatus): string =>
  `Week ${target.week} of a ${target.weeks}-week target`;

/** The short form for a table: "3 years late"; within the target it is "Week 3 of 4". */
export function lateBy(target: TargetStatus): string {
  if (!target.past) return lateness(target);
  return LATE.late(target.overDays < 7 ? days(target.overDays) : span(target.overDays));
}

/** Red is kept for what to ship first: late follow-ups below this rank say so in grey. */
const RED_DOWN_TO_RANK = 3;

/**
 * The late lozenge's colour. Red only where it is late and ranks in the top three (or stands
 * alone, on its own page); a late follow-up further down says the same words in grey, so red
 * on every row does not teach anyone to ignore it.
 */
export function targetTone(
  target: TargetStatus,
  rank?: number,
): 'removed' | 'default' | 'inprogress' {
  if (!target.past) return 'inprogress';
  return rank === undefined || rank <= RED_DOWN_TO_RANK ? 'removed' : 'default';
}

export const personName = (person: PersonRef | undefined, fallback = 'a former user'): string =>
  person?.name ?? fallback;

const SENTENCE_END = /[.!?]$/;

/** Ends a line with a full stop, unless it already ends a sentence. */
/** "the file x" becomes "The file x." */
export const asOpeningSentence = (text: string): string =>
  asSentence(text.charAt(0).toUpperCase() + text.slice(1));

export const asSentence = (text: string): string => {
  const trimmed = text.trim();
  return SENTENCE_END.test(trimmed) ? trimmed : `${trimmed}.`;
};
