/** The words of the owner's review: the act of approving, and what it changed. */
import type { SoreSpotState } from './domain';
import { plural } from './format';

export const APPROVE = {
  /** The first approval. The sore spot's state is "open" once approved, as everywhere else. */
  first: 'Approve',
  again: 'Save the review',
} as const;

/** What approving changed, said in the state the sore spot is in afterwards. */
const SAVED: Partial<Record<SoreSpotState, string>> = {
  open: 'Approved. This sore spot is now open: anyone about to change its code is warned, and each change is counted.',
  healed: 'Approved. Nothing is left unfinished, so this sore spot has healed.',
};

/**
 * What waits for an owner's review, counted where the ranking is read, with one button to the
 * list. The review itself is unchanged: each sore spot is still reviewed by its owner.
 */
export const TO_REVIEW = {
  line: (count: number): string =>
    count === 1
      ? '1 sore spot waits for its owner’s review. Until then it warns nobody.'
      : `${plural(count, 'sore spot')} wait for their owner’s review. Until then they warn nobody.`,
  /** From a review back to the list, while sore spots wait: the next one is one click away. */
  back: 'Back to the sore spots to review',
} as const;

export const savedLine = (state: SoreSpotState): string => SAVED[state] ?? 'Saved.';

/**
 * The work items of the chain with nothing linked in the graph, said once instead of once
 * each: "The fix and 2 follow-ups have nothing linked in the graph yet: WMR-3, WMR-4, WMR-5."
 */
export function nothingLinkedLine(items: ReadonlyArray<{ key: string; role: string }>): string {
  if (items.length === 0) return '';
  const fixes = items.filter((item) => item.role === 'fix').length;
  const followUps = items.length - fixes;
  const who = [
    fixes === 1 ? 'the fix' : fixes > 1 ? plural(fixes, 'fix', 'fixes') : '',
    followUps ? plural(followUps, 'follow-up') : '',
  ]
    .filter(Boolean)
    .join(' and ');
  const keys = items.map((item) => item.key).join(', ');
  const verb = items.length === 1 ? 'has' : 'have';
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} ${verb} nothing linked in the graph yet: ${keys}.`;
}
