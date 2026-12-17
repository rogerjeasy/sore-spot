/**
 * Hits from history, said by the GitHub Action in backfill mode, after its preflight: the past
 * commits that changed the files of the fixes Sore Spot knows. Each is counted as a hit on the
 * sore spots whose places hold one of those files, so "times hit" is not zero on day one.
 *
 * Only what counting needs crosses: the commit's id, its time, a hash of its author (hashed by
 * the Action with the repository's name, and again here with the site's secret), and which of
 * the files already known to Sore Spot it changed. Never a name, an email or a message.
 */
import { asText, BridgeRequestError, MAX_TEXT } from './read';

/** One request holds at most this many commits, and each commit at most this many files. */
export const MAX_HIT_CHANGES = 500;
export const MAX_HIT_PATHS = 50;
/** The Action reads at most this many days back; older commits are dropped here too. */
export const MAX_HISTORY_DAYS = 1000;

export interface HistoryChange {
  /** The commit's id: 40 hex characters, or 64 in a SHA-256 repository. */
  sha: string;
  /** When it was committed, as an ISO 8601 time. */
  at: string;
  /** A one-way hash of its author, made by the Action: 64 hex characters. */
  author: string;
  /** Which of the files Sore Spot sent it knows this commit changed. */
  paths: string[];
}

export interface BridgeBackfillHitsRequest {
  kind: 'backfill_hits';
  repository: string;
  changes: HistoryChange[];
}

/** Counts only: a workflow's log may be public. */
export interface BridgeBackfillHitsReply {
  kind: 'backfill_hits';
  /** Commits in the request that could be read. */
  changesSeen: number;
  /** New hits recorded, one per commit and sore spot. */
  hits: number;
  /** Hits a run before this one already recorded: counted once, never twice. */
  already: number;
  /** Sore spots that took at least one hit, new or already counted. */
  soreSpots: number;
  /** Commits that hit no sore spot open in this repository at the time. */
  ignored: number;
}

const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const HASH = /^[0-9a-f]{64}$/;

const asTime = (value: unknown): string | undefined => {
  const text = asText(value, 40);
  const time = Date.parse(text);
  return text && Number.isFinite(time) ? new Date(time).toISOString() : undefined;
};

function asChange(value: unknown): HistoryChange | undefined {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const sha = asText(raw.sha, 64).toLowerCase();
  const author = asText(raw.author, 64).toLowerCase();
  const at = asTime(raw.at);
  const paths = [
    ...new Set(
      (Array.isArray(raw.paths) ? raw.paths : [])
        .map((path) => asText(path, MAX_TEXT))
        .filter(Boolean),
    ),
  ].slice(0, MAX_HIT_PATHS);
  if (!SHA.test(sha) || !HASH.test(author) || !at || paths.length === 0) return undefined;
  return { sha, at, author, paths };
}

export function toBackfillHits(
  raw: Record<string, unknown>,
  repository: string,
): BridgeBackfillHitsRequest {
  if (!Array.isArray(raw.changes)) throw new BridgeRequestError('The request names no commits.');
  if (raw.changes.length > MAX_HIT_CHANGES)
    throw new BridgeRequestError(`Send at most ${MAX_HIT_CHANGES} past commits a request.`);
  const changes = raw.changes.map(asChange).filter((change) => change !== undefined);
  return { kind: 'backfill_hits', repository, changes };
}
