/** The words of the one pass over every proposed file waiting for a person. */
import { plural, wordFor } from './format';
import type { ProposalFile } from './views/proposals';

export const PROPOSALS = {
  title: 'Files waiting for you to approve',
  lead: 'A merged pull request, past commits or a coding agent said which files each fix changed. A file warns nobody until you approve it. Only incidents you may edit in Jira are listed.',
  /** The one action, on Start here and on the board when nothing was hit or reviewed yet. */
  action: (count: number): string =>
    count === 1 ? 'Approve files for 1 incident' : `Approve files for ${count} incidents`,
  approveAll: (count: number): string => (count === 1 ? 'Approve it' : `Approve all ${count}`),
  /** Names its row, since UI Kit's Button takes no label of its own. */
  approveOne: (key: string): string => `Approve ${key}`,
  openReview: (key: string): string => `Open ${key} to turn a file down`,
  noFollowUp: 'No unfinished follow-up is linked.',
  followUps: (keys: readonly string[]): string =>
    `${wordFor(keys.length, 'Follow-up', 'Follow-ups')}: ${keys.join(', ')}`,
  hiddenFollowUps: (count: number): string =>
    `${plural(count, 'follow-up')} you may not open in Jira.`,
  wordsNone: 'No words on its card yet: write them in its review.',
  wordsDrafted: 'Drafted words, not yet approved',
  wordsApproved: 'The words on its card',
  empty:
    'No files wait for you to approve on an incident you may edit. New sore spots to review are on Follow-ups, under Sore spots.',
  notChecked: (count: number): string =>
    `${plural(count, 'more incident')} with files waiting ${wordFor(count, 'was', 'were')} not checked. Approve these, then open this page again.`,
  yours: 'Your incident',
} as const;

/** Where one file came from, in one line. */
export function sourceLine(file: ProposalFile): string {
  if (file.source === 'backfill') return `From ${file.reason ?? 'past commits'}`;
  if (file.source === 'pull_request') return `From the merged ${file.reason ?? 'pull request'}`;
  const by = file.addedBy?.name ? `, for ${file.addedBy.name}` : '';
  if (file.source === 'hunt') return `Same cause, found by a hunt${by}: ${file.reason ?? ''}`;
  return `Reported by a coding agent${by}`;
}

/** What one pass approved, and what it left, in one calm line. */
export function approvedLine(done: {
  files: number;
  incidents: number;
  refused: number;
  alreadyDecided: number;
}): string {
  const parts = [
    done.files > 0
      ? `Approved, with your name: ${plural(done.files, 'file')} on ${plural(done.incidents, 'incident')}. They now count hits.`
      : 'Nothing was approved.',
    done.refused > 0
      ? `${plural(done.refused, 'incident')} needed the right to edit ${wordFor(done.refused, 'it', 'them')}, so ${wordFor(done.refused, 'its', 'their')} files were left.`
      : '',
    done.alreadyDecided > 0
      ? `${plural(done.alreadyDecided, 'incident')} had ${wordFor(done.alreadyDecided, 'its', 'their')} files decided already. Reload to see them.`
      : '',
  ];
  return parts.filter(Boolean).join(' ');
}
