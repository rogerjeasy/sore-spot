/**
 * Jira's own search, sorted by the two pressure fields Sore Spot writes: the backlog ranked
 * by what the code ran into, outside Sore Spot's screens. Work waiting first, then times run
 * into, the order the board's published rule gives these two counts.
 */
import type { PressureFieldIds } from './settings';

const CUSTOM_FIELD = /^customfield_(\d+)$/;

const cf = (fieldId: string | undefined): string | undefined => {
  const match = fieldId ? CUSTOM_FIELD.exec(fieldId) : null;
  return match ? `cf[${match[1]}]` : undefined;
};

/** The JQL, or nothing while the site's fields are not yet known. */
export function pressureJql(fields: PressureFieldIds): string | undefined {
  const waiting = cf(fields.workWaiting);
  const runInto = cf(fields.runInto);
  if (!waiting || !runInto) return undefined;
  return `${runInto} is not EMPTY ORDER BY ${waiting} DESC, ${runInto} DESC`;
}

/** The address of that search in Jira. */
export function pressureSearchUrl(fields: PressureFieldIds): string | undefined {
  const jql = pressureJql(fields);
  return jql ? `/issues/?jql=${encodeURIComponent(jql)}` : undefined;
}
