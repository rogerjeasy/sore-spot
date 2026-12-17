/** Incidents that keep coming back, read from the site's own history (core/recurrence). */

export interface RecurrenceFollowUp {
  id: string;
  key: string;
  title: string;
  openedAt: string;
  /** Incidents of the same kind that happened after the follow-up was opened. */
  cameBackSince: number;
  /** The same as separate days: within 24 hours of each other is one. Absent before. */
  episodesSince?: number;
  soreSpotId: string;
}

export interface RecurrenceItem {
  title: string;
  count: number;
  /** Separate days it happened on. Absent on a reading taken before days were counted. */
  episodes?: number;
  firstAt: string;
  lastAt: string;
  latestKey: string;
  /** More than 20 of its incidents within 30 days: may be one alert repeating. */
  alertLike?: boolean;
  /**
   * The oldest unfinished follow-up that answers this kind of incident, if there is one.
   * Every other unfinished follow-up of the kind is credited on the board as well.
   */
  followUp?: RecurrenceFollowUp;
}

export interface RecurrenceView {
  readAt: string;
  /** Resolved incidents read. */
  scanned: number;
  /** Kinds of incident that happened more than once. */
  kinds: number;
  /** Incidents that were a repeat of an earlier one. */
  repeats: number;
  /** Kinds with an unfinished follow-up first, then a few without one. */
  items: RecurrenceItem[];
  /** Kinds that came back with no unfinished follow-up linked. Absent on an older reading. */
  withoutFollowUp?: number;
  /** For the board: per follow-up, how many incidents of its kind came back since it opened. */
  byFollowUp: Record<string, number>;
  /** The same, as separate days: what the ranking uses. Absent on an older reading. */
  episodesByFollowUp?: Record<string, number>;
  /** Follow-ups credited by a title group that may be one alert repeating. Absent before. */
  alertLike?: string[];
}

/** One incident counted in a follow-up's came-back number: its key and when it happened. */
export interface MatchedIncident {
  key: string;
  at: string;
}

/** The incidents behind a follow-up's came-back number, as far as this viewer may open them. */
export interface CameBackRows {
  followUpId: string;
  /** Separate days and alerts, as the board says them. */
  episodes: number;
  alerts: number;
  alertLike: boolean;
  /** Newest first, only those the viewer may open in Jira. */
  rows: MatchedIncident[];
  /** Counted, but not listed: the viewer may not open them, or they are past the list's end. */
  notListed: number;
}
