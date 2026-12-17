/** Incidents that keep coming back, read from the site's own history (core/recurrence). */

export interface RecurrenceFollowUp {
  id: string;
  key: string;
  title: string;
  openedAt: string;
  /** Incidents of the same kind that happened after the follow-up was opened. */
  cameBackSince: number;
  soreSpotId: string;
}

export interface RecurrenceItem {
  title: string;
  count: number;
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
  /** Follow-ups credited by a title group that may be one alert repeating. Absent before. */
  alertLike?: string[];
}
