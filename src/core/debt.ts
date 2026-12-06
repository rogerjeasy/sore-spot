/**
 * Follow-up debt over time: how many sore spots were not yet healed at the end of each week,
 * and how many healed in it. Read from each sore spot's incident date and the moment it
 * healed or was retired, so a site sees its own history on the day it installs. Nothing is
 * stored.
 */
import { DAY_MS } from '../shared/domain';

export interface DebtSubject {
  occurredAt: string;
  /** When it healed or was retired. Absent while it is still unhealed. */
  endedAt?: string;
}

export interface DebtWeek {
  /** The last moment of the week, as an ISO date. */
  weekEnd: string;
  /** Not yet healed at the end of the week. */
  open: number;
  /** Healed or retired during the week. */
  healed: number;
}

const WEEK_MS = 7 * DAY_MS;

export function debtByWeek(subjects: readonly DebtSubject[], now: Date, weeks = 52): DebtWeek[] {
  const spans = subjects.map((subject) => ({
    from: new Date(subject.occurredAt).getTime(),
    to: subject.endedAt ? new Date(subject.endedAt).getTime() : Number.POSITIVE_INFINITY,
  }));
  return Array.from({ length: weeks }, (_unused, index) => {
    const end = now.getTime() - (weeks - 1 - index) * WEEK_MS;
    return {
      weekEnd: new Date(end).toISOString(),
      open: spans.filter((span) => span.from <= end && span.to > end).length,
      healed: spans.filter((span) => span.to <= end && span.to > end - WEEK_MS).length,
    };
  });
}

/** The first week with anything in it: the chart starts where the records start. */
export function trimLeadingEmpty(weeks: readonly DebtWeek[]): DebtWeek[] {
  const first = weeks.findIndex((week) => week.open > 0 || week.healed > 0);
  return first === -1 ? [] : weeks.slice(Math.max(0, first - 1));
}
