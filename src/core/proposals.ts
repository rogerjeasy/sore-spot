/**
 * Proposed files, gathered into one pass. A merged pull request, a coding agent, or the
 * GitHub Action's backfill proposes the files a fix changed; each waits, matching nothing, until
 * the incident's owner approves it. Reviewing them one sore spot at a time left a new site's
 * board silent for weeks, so they are gathered here: which files still wait, which sore spots
 * a person may decide, and which files one approval may touch. Pure: the rights themselves
 * are asked of Jira by the caller, exactly as before.
 */
import type { SoreSpotState } from '../shared/domain';
import { isSilent } from '../shared/domain';
import { isRepositoryWide } from './fixFileRules';

export interface ProposalEntry {
  id: string;
  soreSpotId: string;
  kind: string;
  path?: string;
  repository?: string;
  source: string;
  status: string;
  /** The line kept with the file: the pull request, or the past commits, that proposed it. */
  reason?: string;
  addedByName?: string;
  addedAt: string;
}

export interface ProposalSoreSpot {
  id: string;
  state: SoreSpotState;
  ownerAccountId?: string;
}

/** The files waiting on one sore spot. */
export interface Proposal {
  soreSpotId: string;
  entries: ProposalEntry[];
}

export interface ProposalRules {
  /** The site's silent files, such as lock files: never proposed, never approved in a pass. */
  isNoise: (path: string) => boolean;
}

/** Where a proposed file came from. */
export type ProposalSource = 'pull_request' | 'backfill' | 'agent' | 'hunt';

/** The prefix backfill writes on each file it proposes (core/backfillMatch, backfillLine). */
const BACKFILL = 'past commits naming ';

export function proposalSource(entry: Pick<ProposalEntry, 'kind' | 'source' | 'reason'>) {
  if (entry.kind === 'rhyme') return 'hunt' as const;
  if (entry.source === 'agent') return 'agent' as const;
  return entry.reason?.startsWith(BACKFILL) ? ('backfill' as const) : ('pull_request' as const);
}

/**
 * A file still waiting: reported by an agent or proposed by a pull request or past commits,
 * not yet approved or turned down, and not noise. Services and repositories read from records
 * are decided on their own, and what the owner named is already theirs.
 */
function waits(entry: ProposalEntry, rules: ProposalRules): boolean {
  if (entry.status !== 'proposed') return false;
  if (entry.source !== 'agent' && entry.source !== 'pull_request') return false;
  if (entry.kind !== 'file' && entry.kind !== 'rhyme') return false;
  if (!entry.path) return false;
  return !isRepositoryWide(entry.path) && !rules.isNoise(entry.path);
}

const newestFirst = (a: Proposal, b: Proposal): number =>
  (b.entries[0]?.addedAt ?? '').localeCompare(a.entries[0]?.addedAt ?? '');

/**
 * Every sore spot with files waiting, one proposal each: the viewer's own incidents first,
 * then those with the most files, then the newest. Silent sore spots are left out: files
 * approved there would warn nobody.
 */
export function selectProposals(
  soreSpots: readonly ProposalSoreSpot[],
  entries: readonly ProposalEntry[],
  rules: ProposalRules,
  viewerAccountId?: string,
): Proposal[] {
  const open = new Map(
    soreSpots.filter((soreSpot) => !isSilent(soreSpot.state)).map((each) => [each.id, each]),
  );
  const held = new Map<string, ProposalEntry[]>();
  for (const entry of entries) {
    if (!open.has(entry.soreSpotId) || !waits(entry, rules)) continue;
    held.set(entry.soreSpotId, [...(held.get(entry.soreSpotId) ?? []), entry]);
  }
  const yours = (proposal: Proposal): number =>
    viewerAccountId && open.get(proposal.soreSpotId)?.ownerAccountId === viewerAccountId ? 1 : 0;
  return [...held.entries()]
    .map(([soreSpotId, waiting]) => ({
      soreSpotId,
      entries: [...waiting].sort((a, b) => b.addedAt.localeCompare(a.addedAt)),
    }))
    .sort(
      (a, b) => yours(b) - yours(a) || b.entries.length - a.entries.length || newestFirst(a, b),
    );
}

/** The rights filter: only sore spots whose incident the viewer may edit, asked of Jira. */
export const mayApprove = (
  proposals: readonly Proposal[],
  decidable: ReadonlySet<string>,
): Proposal[] => proposals.filter((proposal) => decidable.has(proposal.soreSpotId));

/**
 * What one approval may touch on a sore spot: the files the person saw on screen that still
 * wait now. A file turned down since is left alone, and a file that arrived since is not
 * approved unseen.
 */
export function toApprove(
  stored: readonly ProposalEntry[],
  seenIds: readonly string[],
  rules: ProposalRules,
): ProposalEntry[] {
  const seen = new Set(seenIds);
  return stored.filter((entry) => seen.has(entry.id) && waits(entry, rules));
}
