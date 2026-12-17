/** The board: three numbers and four lists (description, section 8.7). */
import type { EndedHow } from '../historyWords';
import type { SinceInstall } from '../../core/sinceInstall';
import type { SampleWorldId } from './start';
import type { AnswerKind, World } from '../domain';
import type { StopgapNote } from './healing';
import type { DebtPoint, HealingReceipt, HeldCount } from './receipt';
import type { FollowUpPressure, TouchRow, WaitingItem } from './pressure';
import type { RecurrenceView } from './recurrence';
import type { ReviewListItem } from './review';

export interface BoardNumbers {
  unfinishedFollowUps: number;
  /**
   * The incidents those follow-ups come from: one sore spot each, to review or open. Absent on
   * the gadget, which does not list sore spots.
   */
  incidents?: number;
  /** The age in days of the oldest unfinished follow-up. Absent when there is none. */
  oldestDays?: number;
  workWaiting: number;
  plansChanged: number;
}

/** A healed sore spot, with what healed it and how long the promise took. */
export interface HistoryItem extends ReviewListItem {
  healedAt: string;
  /** One line per follow-up: what counted, and which record showed it. */
  healedBy: string[];
  /** Days from the incident to the healing. */
  tookDays: number;
  /** For a healed sore spot the viewer may read: what it cost, and whether its cure held. */
  receipt?: HealingReceipt;
  /** Ended without a deployment: closed before install, or Done with no code to deploy. */
  ended?: Exclude<EndedHow, 'deployed'>;
}

/**
 * A repeat: a later incident on code that an earlier sore spot had already marked, with
 * how the changes that met the earlier one were answered.
 */
export interface RepeatItem {
  later: ReviewListItem;
  earlier: ReviewListItem;
  /** The places they share. Pairs outside the viewer's audience are not listed at all. */
  paths: string[];
  /** Changes that met the earlier sore spot, and their current answers. */
  earlierTouches: number;
  earlierAnswers: Record<AnswerKind, number>;
  /** The earlier sore spot had healed before the later incident: its cure did not hold. */
  reinjured?: { daysAfterHealing: number; healedAt: string };
}

/** A sore spot whose recent touches were all answered "not affected". */
export interface NoisyItem {
  soreSpot: ReviewListItem;
  touches: number;
}

/** A sore spot with files no change has met for a long time. */
export interface StaleFilesItem {
  soreSpot: ReviewListItem;
  paths: string[];
  count: number;
}

/** A change in Jira that Sore Spot asked for and could not yet make. It is retried a few times, then given up. */
export interface PendingEffectItem {
  id: string;
  what: string;
  workItemKey?: string;
  attempts: number;
  /** Tried as often as Sore Spot tries: it is no longer retried. */
  givenUp: boolean;
  /** Jira's refusal in plain words: never its JSON. */
  lastError?: string;
  since: string;
}

/** What the board asks someone to look at: nothing here is urgent, all of it is true. */
export interface AttentionView {
  noisy: NoisyItem[];
  staleFiles: StaleFilesItem[];
  /** Listed for Jira admins only. */
  pending: PendingEffectItem[];
  /** For anyone else: how many there are, so the board does not pretend all is written. */
  pendingHidden: number;
  /** Jira refused the weekly digest because the site has outgoing email off: said once. */
  emailOff?: boolean;
}

export interface WorldSummary {
  world: World;
  soreSpots: number;
}

export interface BoardView {
  world: World;
  /** Both worlds, so the screen can offer the other one. Real and sample never mix. */
  worlds: WorldSummary[];
  /** Which sample world is loaded, to name it on the switch. */
  sampleWorld?: SampleWorldId;
  numbers: BoardNumbers;
  /** On this site's own board: what changed since Sore Spot was installed. Counts only. */
  sinceInstall?: SinceInstall;
  hurtsMost: FollowUpPressure[];
  /** Linked work that is itself an incident or a monitoring alert: listed apart, never ranked. */
  linked: FollowUpPressure[];
  waiting: WaitingItem[];
  toReview: ReviewListItem[];
  open: ReviewListItem[];
  history: HistoryItem[];
  /** Stopgaps on healed sore spots that are safe to remove, and whether cleanup is open. */
  stopgaps: StopgapNote[];
  repeats: RepeatItem[];
  attention: AttentionView;
  /** Follow-up debt, week by week, from the records. Empty when there is nothing yet. */
  debt: DebtPoint[];
  /** Proposals of files waiting for this viewer. On this site's own board only. */
  proposalsWaiting?: number;
  /**
   * Whether a code host is paired and backfill ran, read from the same records as Start here,
   * so the board's empty state names the next step. On this site's own board only.
   */
  codeHost?: { paired: boolean; backfillRan: boolean };
  /** This site's incidents that keep coming back. Never for the sample world. */
  recurrence?: RecurrenceView;
  held: HeldCount;
  /** Jira's own search, sorted by the two pressure fields. Absent until the fields exist. */
  backlogSearch?: string;
  /**
   * Work items past the limit of what one look asks Jira (5,000): never checked for this
   * viewer, so left out of the rows above. Absent when every one was checked.
   */
  unchecked?: number;
}

/** Which rows a number opens. */
export type NumberKind = 'run_into' | 'plans_changed';

export interface NumberRows {
  kind: NumberKind;
  /** Set when the rows belong to one follow-up; absent for the board's own number. */
  followUpId?: string;
  rows: TouchRow[];
}

/** The dashboard gadget, "What hurts most": the top of the Ranked tab, and the two numbers beside it. */
export interface GadgetView {
  world: World;
  numbers: BoardNumbers;
  top: FollowUpPressure[];
  /** One short reason a row, beside it: how it compares with its neighbour (rankWords). */
  reasons: string[];
  /** The gadget was set to one world, rather than left on the default. */
  pinned: boolean;
  /** This site has sore spots of its own. */
  siteHasRecords: boolean;
}
