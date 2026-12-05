/** The board: three numbers and four lists (description, section 8.7). */
import type { World } from '../domain';
import type { StopgapNote } from './healing';
import type { FollowUpPressure, TouchRow, WaitingItem } from './pressure';
import type { ReviewListItem } from './review';

export interface BoardNumbers {
  unfinishedFollowUps: number;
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
}

export interface WorldSummary {
  world: World;
  soreSpots: number;
}

export interface BoardView {
  world: World;
  /** Both worlds, so the screen can offer the other one. Real and sample never mix. */
  worlds: WorldSummary[];
  numbers: BoardNumbers;
  hurtsMost: FollowUpPressure[];
  waiting: WaitingItem[];
  toReview: ReviewListItem[];
  open: ReviewListItem[];
  history: HistoryItem[];
  /** Stopgaps on healed sore spots that are safe to remove, and whether cleanup is open. */
  stopgaps: StopgapNote[];
}

/** Which rows a number opens. */
export type NumberKind = 'run_into' | 'plans_changed';

export interface NumberRows {
  kind: NumberKind;
  /** Set when the rows belong to one follow-up; absent for the board's own number. */
  followUpId?: string;
  rows: TouchRow[];
}

/** The dashboard gadget: the top of "What hurts most", and the two numbers beside it. */
export interface GadgetView {
  world: World;
  numbers: BoardNumbers;
  top: FollowUpPressure[];
}
