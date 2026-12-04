/**
 * Severity (architecture, section 8.4). Jira Service Management has no severity field,
 * so severity is the incident's priority, with a major incident ranked above every priority.
 * Level 0 is the most severe.
 */

export interface SeverityFact {
  priorityName?: string;
  isMajor: boolean;
}

const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The position of a priority in the site's own order. Unknown priorities rank below all. */
export function priorityLevel(priorityName: string | undefined, order: readonly string[]): number {
  if (!priorityName) return order.length;
  const index = order.findIndex((name) => sameName(name, priorityName));
  return index === -1 ? order.length : index;
}

/** A major incident is at least as severe as the site's highest priority. */
export function severityLevel(fact: SeverityFact, order: readonly string[]): number {
  return fact.isMajor ? 0 : priorityLevel(fact.priorityName, order);
}

/** For ordering cards: major incidents first, then by priority. Lower sorts first. */
export function severitySortKey(fact: SeverityFact, order: readonly string[]): number {
  return fact.isMajor ? -1 : priorityLevel(fact.priorityName, order);
}
