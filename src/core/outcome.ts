/**
 * The result of a check for the change as a whole (architecture, sections 8.1 and 8.2),
 * and the order and limit of its cards (section 8.3).
 */
import type { Asked, CheckOutcome, SoreSpotState } from '../shared/domain';
import { isSilent, MAX_CARDS } from '../shared/domain';

export interface OutcomeInput {
  state: SoreSpotState;
  asked: Asked;
  /** The change's current answer for this sore spot is acceptable. */
  answered: boolean;
  /** The change's current answer for this sore spot is "waiting". */
  waiting: boolean;
}

export interface OutcomeContext {
  /** The change is the follow-up itself. */
  isCure: boolean;
}

export function decideOutcome(
  cards: readonly OutcomeInput[],
  context: OutcomeContext,
): CheckOutcome {
  // Healed and retired sore spots are silent. The others speak, and only open ones ask.
  const speaking = cards.filter((card) => !isSilent(card.state));
  // Hands off outranks everything, the cure included: no answer lets an agent go ahead.
  if (speaking.some((card) => card.asked === 'person_only')) return 'hands_off';
  if (context.isCure) return 'cure';
  if (speaking.length === 0) return 'nothing';
  const unanswered = speaking.some((card) => card.asked !== 'nothing' && !card.answered);
  if (unanswered) return 'answer_needed';
  return speaking.some((card) => card.waiting) ? 'waiting' : 'note';
}

export interface Orderable {
  /** Lower is more severe. Major incidents sort before every priority. */
  severityKey: number;
  occurredAt: string;
}

/** Most severe first, then newest. At most three cards, with a count of the rest. */
export function selectCards<T extends Orderable>(
  items: readonly T[],
): { shown: T[]; more: number } {
  const ordered = [...items].sort(
    (a, b) => a.severityKey - b.severityKey || b.occurredAt.localeCompare(a.occurredAt),
  );
  return { shown: ordered.slice(0, MAX_CARDS), more: Math.max(0, ordered.length - MAX_CARDS) };
}
