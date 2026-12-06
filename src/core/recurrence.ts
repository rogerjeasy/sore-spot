/**
 * Incidents that keep coming back: resolved incidents with the same title, once the parts
 * that change every time are taken out (ticket numbers, ids, tool tags in brackets). A
 * repeat incident is the plainest sign that the follow-up of the first one never shipped.
 * Nothing is guessed: two incidents repeat only when their titles read the same.
 */

export interface Sighting {
  id: string;
  key: string;
  title: string;
  occurredAt: string;
}

export interface Recurrence {
  /** The title with its changing parts taken out: the group's identity. */
  titleKey: string;
  /** The newest incident's own title, as people know it. */
  title: string;
  count: number;
  firstAt: string;
  lastAt: string;
  latestKey: string;
  /** Every incident of the group, newest first. */
  sightings: Sighting[];
}

const MIN_WORDS = 2;

/** "[Splunk] Login failure EID2845 on web-3" and "[ELK] Login failure EID9 on web-7" read alike. */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\S*\d\S*/g, ' ')
    .replace(/[^\p{L}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const byNewest = (a: Sighting, b: Sighting): number => b.occurredAt.localeCompare(a.occurredAt);

function toRecurrence(titleKey: string, sightings: Sighting[]): Recurrence {
  const ordered = [...sightings].sort(byNewest);
  const newest = ordered[0] as Sighting;
  return {
    titleKey,
    title: newest.title,
    count: ordered.length,
    firstAt: (ordered[ordered.length - 1] as Sighting).occurredAt,
    lastAt: newest.occurredAt,
    latestKey: newest.key,
    sightings: ordered,
  };
}

/** Groups of two or more incidents that read the same, the most frequent first. */
export function findRecurrences(sightings: readonly Sighting[]): Recurrence[] {
  const groups = new Map<string, Sighting[]>();
  for (const sighting of sightings) {
    const key = normalizeTitle(sighting.title);
    if (key.split(' ').length < MIN_WORDS) continue;
    groups.set(key, [...(groups.get(key) ?? []), sighting]);
  }
  return [...groups.entries()]
    .filter(([, group]) => group.length > 1)
    .map(([key, group]) => toRecurrence(key, group))
    .sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));
}

/** How many incidents of the group happened after a moment, such as a follow-up's opening. */
export const cameBackSince = (recurrence: Recurrence, since: string): number =>
  recurrence.sightings.filter((sighting) => sighting.occurredAt > since).length;
