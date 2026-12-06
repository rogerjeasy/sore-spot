/**
 * The target for a follow-up. Atlassian's incident handbook gives "priority actions" an SLO
 * of 4 or 8 weeks. Sore Spot gives the first to follow-ups of incidents severe enough to ask
 * for an answer, and the second to the rest. A team may change both. A target never changes
 * a rank: it says how late a promise is, in the handbook's own unit.
 */
import { DAY_MS } from '../shared/domain';
import type { TargetStatus } from '../shared/views/pressure';

export interface TargetRules {
  answerLevels: number;
  targetWeeks: { severe: number; other: number };
}

/** The target for a follow-up whose most severe incident is at this level (0 is the most). */
export function targetWeeksAt(level: number, rules: TargetRules): number {
  return level < rules.answerLevels ? rules.targetWeeks.severe : rules.targetWeeks.other;
}

export function targetStatus(ageDays: number, weeks: number): TargetStatus {
  const days = Math.max(0, Math.floor(ageDays));
  const overDays = Math.max(0, days - weeks * 7);
  return { weeks, week: Math.floor(days / 7) + 1, past: overDays > 0, overDays };
}

/** Whole days between two moments, never negative. */
export function daysBetween(from: string, to: string): number {
  return Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS));
}
