/**
 * Hits from history, in words: where "times hit" says some of its count was read from the
 * repository's git history by backfill, not seen live on a pull request or by an agent.
 */
import { plural } from './format';

/** Under the hit count: "Includes 36 past changes read from git history by backfill." */
export const historyNote = (fromHistory: number | undefined): string =>
  fromHistory
    ? `Includes ${plural(fromHistory, 'past change')} read from git history by backfill.`
    : '';

/** On a row behind the count: a past commit has no work item, so this says what it is. */
export const HISTORY_ROW = 'A past commit, from git history';
