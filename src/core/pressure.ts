/**
 * Pressure is counted, never estimated (architecture, section 9.3).
 * Every number here is a count of ledger rows, so every number can be traced.
 */
import type { ActorKind, AnswerKind } from '../shared/domain';
import { DAY_MS, PRESSURE_WINDOW_DAYS } from '../shared/domain';
import type { PressureCounts } from '../shared/views/pressure';

export interface TouchFact {
  soreSpotId: string;
  /** One change touches one sore spot at most once. */
  changeKey: string;
  actorKind: ActorKind;
  /** A one-way hash of the person behind the touch. Never a name. */
  actorHash: string;
  at: string;
  /** "history": a past commit read by backfill. Counted like any other hit, and said apart. */
  surface?: string;
}

export interface CurrentAnswerFact {
  soreSpotId: string;
  changeKey: string;
  kind: AnswerKind;
  at: string;
}

export interface PressureInput {
  /** The open sore spots this follow-up would heal. */
  soreSpotIds: readonly string[];
  touches: readonly TouchFact[];
  /** The latest answer per change and sore spot. */
  answers: readonly CurrentAnswerFact[];
  /** Work items whose waiting entry has not been released. Not limited to the window. */
  workWaiting: number;
  now: Date;
}

export function windowStart(now: Date, days = PRESSURE_WINDOW_DAYS): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

const inWindow = (at: string, since: Date): boolean => new Date(at).getTime() >= since.getTime();

function distinctActors(touches: readonly TouchFact[], kind: ActorKind): number {
  const actors = touches
    .filter((touch) => touch.actorKind === kind)
    .map((touch) => touch.actorHash);
  return new Set(actors).size;
}

/** A change that touches two of the follow-up's sore spots counts once. */
function distinctChanges(rows: ReadonlyArray<{ changeKey: string }>): number {
  return new Set(rows.map((row) => row.changeKey)).size;
}

export function countPressure(input: PressureInput): PressureCounts {
  const mine = new Set(input.soreSpotIds);
  const since = windowStart(input.now);
  const touches = input.touches.filter(
    (touch) => mine.has(touch.soreSpotId) && inWindow(touch.at, since),
  );
  const plansChanged = input.answers.filter(
    (answer) =>
      mine.has(answer.soreSpotId) && answer.kind === 'plan_changed' && inWindow(answer.at, since),
  );
  return {
    runInto: distinctChanges(touches),
    fromHistory: distinctChanges(touches.filter((touch) => touch.surface === 'history')),
    byPeople: distinctActors(touches, 'person'),
    byAgents: distinctActors(touches, 'agent'),
    plansChanged: distinctChanges(plansChanged),
    workWaiting: input.workWaiting,
    incidents: mine.size,
  };
}

export function ageInDays(createdAt: string, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(createdAt).getTime()) / DAY_MS));
}
