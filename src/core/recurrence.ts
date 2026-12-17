/**
 * Incidents that keep coming back: resolved incidents with the same title, once the parts
 * that change every time are taken out (ticket numbers, ids, tool tags in brackets). A
 * repeat incident is the plainest sign that the follow-up of the first one never shipped.
 * Nothing is guessed: two incidents repeat only when their titles read the same, and every
 * count from here is said as matched by title.
 *
 * A title match is counted in episodes, not raw incidents: an alert that opens a ticket each
 * time it fires files many on one bad day. Incidents within 24 hours of an episode's first
 * one are that one episode, so "came back on 4 separate days (161 alerts with the same
 * title)" says both, and the ranking uses the first.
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
  /** Separate days it happened on: incidents within 24 hours of each other are one episode. */
  episodes: number;
  firstAt: string;
  lastAt: string;
  latestKey: string;
  /** Every incident of the group, newest first. */
  sightings: Sighting[];
  /** More incidents within 30 days than people file: likely one alert opening tickets. */
  alertLike: boolean;
}

/**
 * A title group looks like one alert repeating when more than 20 of its incidents fall within
 * any 30 days: about one every working day. People open an incident, and review it, a few times
 * a month at most for the same thing; an alerting rule that opens a ticket each time it fires
 * does it daily. The count is still shown, with that doubt beside it.
 */
export const ALERT_LIKE = { incidents: 20, days: 30 } as const;

const DAY_MS = 86_400_000;

/** The most incidents of a group within any 30 days. */
export function busiestMonth(sightings: readonly Sighting[]): number {
  const times = sightings.map((each) => Date.parse(each.occurredAt)).sort((a, b) => a - b);
  const span = ALERT_LIKE.days * DAY_MS;
  let most = 0;
  let start = 0;
  for (let end = 0; end < times.length; end += 1) {
    while ((times[end] as number) - (times[start] as number) >= span) start += 1;
    most = Math.max(most, end - start + 1);
  }
  return most;
}

/** Incidents of one title within this many hours of an episode's first are that episode. */
export const EPISODE_HOURS = 24;

/**
 * How many separate episodes these incidents make. Each episode starts with the earliest
 * incident not yet in one and holds every incident within 24 hours of that start. It does not
 * chain: an alert that fires every 12 hours for ten days is ten episodes, not one.
 */
export function countEpisodes(sightings: readonly Pick<Sighting, 'occurredAt'>[]): number {
  const times = sightings.map((each) => Date.parse(each.occurredAt)).sort((a, b) => a - b);
  const span = EPISODE_HOURS * 3_600_000;
  let episodes = 0;
  let start = Number.NEGATIVE_INFINITY;
  for (const time of times) {
    if (time - start < span) continue;
    episodes += 1;
    start = time;
  }
  return episodes;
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
    episodes: countEpisodes(ordered),
    firstAt: (ordered[ordered.length - 1] as Sighting).occurredAt,
    lastAt: newest.occurredAt,
    latestKey: newest.key,
    sightings: ordered,
    alertLike: busiestMonth(ordered) > ALERT_LIKE.incidents,
  };
}

/**
 * Groups of two or more incidents that read the same, the one that came back on the most
 * separate days first, then the most incidents.
 */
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
    .sort(
      (a, b) => b.episodes - a.episodes || b.count - a.count || b.lastAt.localeCompare(a.lastAt),
    );
}

/** How many incidents of the group happened after a moment, such as a follow-up's opening. */
export const cameBackSince = (recurrence: Recurrence, since: string): number =>
  recurrence.sightings.filter((sighting) => sighting.occurredAt > since).length;

/** What came back after a moment, both ways: separate days (episodes), and raw incidents. */
export interface CameBackCount {
  episodes: number;
  alerts: number;
}

export function cameBackAfter(recurrence: Recurrence, since: string): CameBackCount {
  const later = recurrence.sightings.filter((sighting) => sighting.occurredAt > since);
  return { episodes: countEpisodes(later), alerts: later.length };
}

/** The incidents that came back after a moment, newest first, at most `limit` of them. */
export const matchedAfter = (recurrence: Recurrence, since: string, limit: number): Sighting[] =>
  recurrence.sightings.filter((sighting) => sighting.occurredAt > since).slice(0, limit);
