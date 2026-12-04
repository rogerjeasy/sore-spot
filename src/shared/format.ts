/** How dates, counts and people are put into words. One place, so every surface agrees. */
import type { PersonRef } from './views/card';

const DAY_MONTH: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', timeZone: 'UTC' };
const FULL: Intl.DateTimeFormatOptions = { ...DAY_MONTH, year: 'numeric' };

/** "12 June 2026". */
export const formatDate = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', FULL).format(new Date(iso));

/** "12 June". */
export const formatDayMonth = (iso: string): string =>
  new Intl.DateTimeFormat('en-GB', DAY_MONTH).format(new Date(iso));

/** "1 task", "2 tasks". */
export const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count} ${count === 1 ? singular : pluralForm}`;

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
