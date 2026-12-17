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
  /**
   * The change is a follow-up of this very sore spot: it is the cure, here and only here. The
   * cure is a name for the result, never an exemption: at a level that asks, its card asks as
   * any other does (a quick answer, "the follow-up's fix"), and at "confirm" a person confirms.
   */
  cure?: boolean;
}

export function decideOutcome(cards: readonly OutcomeInput[]): CheckOutcome {
  // Healed and retired sore spots are silent. The others speak, and only open ones ask.
  const speaking = cards.filter((card) => !isSilent(card.state));
  // Hands off outranks everything, the cure included: no answer lets an agent go ahead.
  if (speaking.some((card) => card.asked === 'person_only')) return 'hands_off';
  // Naming a follow-up's key passes over nothing: a title is anyone's to write, and the change
  // may be the one that removes the stopgap. Every card that asks needs its answer, the cure's
  // own included; only where nothing is asked does the cure pass unanswered.
  const unanswered = speaking.some((card) => card.asked !== 'nothing' && !card.answered);
  if (unanswered) return 'answer_needed';
  if (speaking.some((card) => card.waiting)) return 'waiting';
  if (speaking.some((card) => card.cure === true)) return 'cure';
  return speaking.length === 0 ? 'nothing' : 'note';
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
