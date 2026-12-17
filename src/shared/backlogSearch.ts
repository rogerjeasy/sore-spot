/**
 * Jira's own search, sorted by the two pressure fields Sore Spot writes: the backlog sorted
 * by the two counts, outside Sore Spot's screens. Work waiting first, then times hit, the
 * order the board's published rule gives these two counts; the rule's other measures (shared
 * incidents, incidents that came back, age) are not fields, so this is not the board's full
 * ranking. It keeps to the projects of the follow-ups the board ranks, so the sample world's
 * project and the site's own stay apart.
 */
import type { PressureFieldIds } from './settings';

const CUSTOM_FIELD = /^customfield_(\d+)$/;

const cf = (fieldId: string | undefined): string | undefined => {
  const match = fieldId ? CUSTOM_FIELD.exec(fieldId) : null;
  return match ? `cf[${match[1]}]` : undefined;
};

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,254}$/;

/** "project in (OPS, PAY) AND ", or nothing when no project key is a plain one. */
function projectClause(projects: readonly string[]): string {
  const keys = [...new Set(projects)].filter((key) => PROJECT_KEY.test(key));
  return keys.length > 0 ? `project in (${keys.join(', ')}) AND ` : '';
}

/** The JQL, or nothing while the site's fields are not yet known. */
export function pressureJql(
  fields: PressureFieldIds,
  projects: readonly string[] = [],
): string | undefined {
  const waiting = cf(fields.workWaiting);
  const runInto = cf(fields.runInto);
  if (!waiting || !runInto) return undefined;
  return `${projectClause(projects)}${runInto} is not EMPTY ORDER BY ${waiting} DESC, ${runInto} DESC`;
}

/** The address of that search in Jira. */
export function pressureSearchUrl(
  fields: PressureFieldIds,
  projects: readonly string[] = [],
): string | undefined {
  const jql = pressureJql(fields, projects);
  return jql ? `/issues/?jql=${encodeURIComponent(jql)}` : undefined;
}
