/** How dates, counts and people are put into words. One place, so every surface agrees. */
import type { PersonRef } from './views/card';

const DAY_MONTH: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' };
const FULL: Intl.DateTimeFormatOptions = { ...DAY_MONTH, year: 'numeric' };
const FALLBACK_ZONE = 'UTC';

let zone = FALLBACK_ZONE;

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

const inWords = (iso: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: zone }).format(new Date(iso));

/** "12 June 2026". */
export const formatDate = (iso: string): string => inWords(iso, FULL);

/** "12 June". */
export const formatDayMonth = (iso: string): string => inWords(iso, DAY_MONTH);

/** "task" or "tasks", for a count shown apart from its word. */
export const wordFor = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  count === 1 ? singular : pluralForm;

/** "1 task", "2 tasks". */
export const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count} ${wordFor(count, singular, pluralForm)}`;

/** "11 times", "once" reads oddly beside numbers, so counts stay numeric. */
export const times = (count: number): string => plural(count, 'time');

export const days = (count: number): string => plural(count, 'day');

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
