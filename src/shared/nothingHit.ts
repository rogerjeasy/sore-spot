/**
 * What the board says on a site's own records while nothing has hit any follow-up yet. It reads
 * the same records as the first-week steps on Start here, so it never asks for a step that
 * Start here already marks done.
 */
import { PROPOSALS } from './proposalWords';
import { PAIR_BUTTON } from './words';

export interface NothingHitFacts {
  /** A GitHub repository or Bitbucket workspace is paired. Unknown counts as not paired. */
  paired?: boolean;
  /** Backfill proposed files, or counted past commits, on this site. */
  backfillRan?: boolean;
  /** Proposals of files waiting for this viewer. */
  proposals?: number;
}

export interface NothingHitNext {
  line: string;
  /** The one button, if there is a step a button can take. */
  action: 'proposals' | 'pair' | 'none';
  button?: string;
}

const NOTHING_YET = 'Nothing has hit these yet.';

export function nothingHitNext(facts: NothingHitFacts): NothingHitNext {
  const proposals = facts.proposals ?? 0;
  if (proposals > 0)
    return {
      line: `${NOTHING_YET} A fix’s files count hits once a person approves them.`,
      action: 'proposals',
      button: PROPOSALS.action(proposals),
    };
  if (!facts.paired)
    return {
      line: `${NOTHING_YET} Hits are counted when a pull request or a coding agent checks a change to their files. Pair GitHub or Bitbucket in Settings; on GitHub, run backfill once to name each fix’s files.`,
      action: 'pair',
      button: PAIR_BUTTON,
    };
  if (!facts.backfillRan)
    return {
      line: `${NOTHING_YET} The code host is paired. Next: Run backfill once on GitHub (Actions → Sore Spot backfill), so past commits name each fix’s files.`,
      action: 'none',
    };
  return {
    line: `${NOTHING_YET} Hits are counted when a pull request or a coding agent checks a change to their files.`,
    action: 'none',
  };
}
