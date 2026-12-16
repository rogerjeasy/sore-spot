/**
 * Past commits, said by the GitHub Action in backfill mode: for each work item key (or another
 * tracker's id) named in the repository's history, the files those commits changed. Sore Spot
 * proposes them to the sore spots it knows, exactly like a merged pull request's files: they
 * warn nobody until the incident's owner approves them. No person stands behind it.
 */
import { asCount, asKeys, asText, BridgeRequestError, MAX_TEXT } from './read';

/** One request holds at most this many keys, and each key at most this many files. */
export const MAX_BACKFILL_ITEMS = 25;
export const MAX_BACKFILL_PATHS = 50;

/** Another tracker's id, such as Phabricator's T216140: letters, digits and a few marks. */
const REF = /^[A-Za-z0-9][A-Za-z0-9._:#-]{0,39}$/;

export interface BackfillItem {
  /** A Jira work item key named in the commits. */
  key?: string;
  /** Or another tracker's id, found only in the summary of a work item Sore Spot knows. */
  ref?: string;
  /** The files those commits changed, still in the repository, most often changed first. */
  paths: string[];
  /** How many commits named it. */
  commits: number;
}

export interface BridgeBackfillRequest {
  kind: 'backfill';
  repository: string;
  items: BackfillItem[];
}

/** Counts only: a workflow's log may be public. */
export interface BridgeBackfillReply {
  kind: 'backfill';
  /** Keys and ids in the request. */
  keysSeen: number;
  /** Of them, those that named a sore spot Sore Spot knows, still open. */
  matched: number;
  /** New proposed places, over every sore spot. */
  filesProposed: number;
  /** Keys and ids that named no sore spot Sore Spot knows: nothing was done with them. */
  ignored: number;
}

const asPaths = (value: unknown): string[] =>
  [
    ...new Set(
      (Array.isArray(value) ? value : []).map((path) => asText(path, MAX_TEXT)).filter(Boolean),
    ),
  ].slice(0, MAX_BACKFILL_PATHS);

function asItem(value: unknown): BackfillItem | undefined {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const paths = asPaths(raw.paths);
  const commits = asCount(raw.commits) ?? 1;
  const [key] = asKeys([raw.key]);
  if (key) return paths.length ? { key, paths, commits } : undefined;
  const ref = asText(raw.ref, 40);
  return REF.test(ref) && paths.length ? { ref, paths, commits } : undefined;
}

export function toBackfill(
  raw: Record<string, unknown>,
  repository: string,
): BridgeBackfillRequest {
  if (!Array.isArray(raw.items)) throw new BridgeRequestError('The request names no commits.');
  if (raw.items.length > MAX_BACKFILL_ITEMS)
    throw new BridgeRequestError(`Send at most ${MAX_BACKFILL_ITEMS} keys a request.`);
  const items = raw.items.map(asItem).filter((item) => item !== undefined);
  return { kind: 'backfill', repository, items };
}
