/** The words of the owner's review: the act of approving, and what it changed. */
import type { SoreSpotState } from './domain';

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

export const savedLine = (state: SoreSpotState): string => SAVED[state] ?? 'Saved.';
