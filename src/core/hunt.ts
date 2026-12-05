/**
 * What a hunt's report may contain (architecture, section 10.2). A report is untrusted
 * input from an agent: it is parsed, capped and checked here, and stored only as proposals
 * that do nothing until the incident's owner approves them.
 */
import { createSilentFileTest, isPlainPath, normalizePath } from './paths';

/** More places than this are not a list of rhymes; they are a search that went wide. */
export const MAX_PROPOSALS = 20;
export const MAX_REASON_LENGTH = 300;

export interface Proposal {
  path: string;
  reason: string;
}

export interface ReportCheck {
  accepted: Proposal[];
  /** Places left out, each with why, so the agent can say so plainly. */
  dropped: { path: string; why: string }[];
}

/** "path | reason" or "path — reason", one per line. */
const SEPARATOR = /\s*(?:\||—|\s-\s)\s*/u;

export function parseProposals(text: string): Proposal[] {
  return text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [path = '', ...rest] = line.split(SEPARATOR);
      return { path: path.trim(), reason: rest.join(' ').trim() };
    });
}

function whyNot(proposal: Proposal, isSilent: (path: string) => boolean): string | undefined {
  if (!isPlainPath(proposal.path)) return 'not a plain path in the repository';
  if (!proposal.reason) return 'no line of reason';
  if (proposal.reason.length > MAX_REASON_LENGTH) return 'the reason is longer than one line';
  if (!isPlainPath(proposal.reason)) return 'the reason holds characters that cannot be shown';
  if (isSilent(proposal.path)) return 'a file of a kind that says nothing, such as a lock file';
  return undefined;
}

/** Keeps the proposals that may be shown to the owner, and says why each other one was not. */
export function checkReport(
  proposals: readonly Proposal[],
  known: ReadonlySet<string>,
  silentPatterns: readonly string[],
): ReportCheck {
  const isSilent = createSilentFileTest(silentPatterns);
  const seen = new Set(known);
  const result: ReportCheck = { accepted: [], dropped: [] };
  for (const proposal of proposals) {
    const why = whyNot(proposal, isSilent);
    const path = why ? proposal.path : normalizePath(proposal.path);
    if (why) result.dropped.push({ path, why });
    else if (seen.has(path)) result.dropped.push({ path, why: 'already known or turned down' });
    else if (result.accepted.length >= MAX_PROPOSALS)
      result.dropped.push({ path, why: `more than ${MAX_PROPOSALS} places` });
    else {
      seen.add(path);
      result.accepted.push({ path, reason: proposal.reason });
    }
  }
  return result;
}
