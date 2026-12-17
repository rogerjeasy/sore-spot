/** The healing receipt: what one sore spot cost while it was open, and whether its cure held. */

export interface Reinjured {
  /**
   * The later incident whose sore spot shares a place with this one. Absent when its story
   * is not shared: the receipt then says that a later incident hurt the code, not which.
   */
  incidentKey?: string;
  occurredAt: string;
  daysAfterHealing: number;
}

export interface HealingReceipt {
  occurredAt: string;
  healedAt: string;
  /** Days from the incident to the healing. */
  tookDays: number;
  /** The target in weeks, from Atlassian's incident handbook unless the team changed it. */
  targetWeeks: number;
  withinTarget: boolean;
  /** Changes that ran into it while it was open. */
  runInto: number;
  /** Answers of "plan changed": work that changed its plan after a warning. */
  plansChanged: number;
  /** Work items that were waiting for its follow-ups and were told to go ahead. */
  workReleased: number;
  /** Present when a later incident hurt the same place after it healed: the cure did not hold. */
  reinjured?: Reinjured;
  /** Healed at least the settling time ago, and not re-injured: the cure held so far. */
  heldDays?: number;
  /**
   * The incident is from a replayed sample story and the healing happened live: the two
   * dates are years apart while the days are counted on one clock, so only the days are said.
   */
  daysOnly?: boolean;
}

/** One week of follow-up debt on the board's chart. */
export interface DebtPoint {
  weekEnd: string;
  open: number;
  healed: number;
}

/** Of the sore spots healed long enough ago to say, how many have not been hurt again. */
export interface HeldCount {
  held: number;
  of: number;
  afterDays: number;
}
