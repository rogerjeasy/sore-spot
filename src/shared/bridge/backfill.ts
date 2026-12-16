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

/**
 * Another tracker's id, such as Phabricator's T216140: it starts with a letter and holds a digit,
 * so a plain word can never be asked about and the preflight cannot probe titles for words.
 */
const REF = /^(?=[^\d]*\d)[A-Za-z][A-Za-z0-9._:#-]{1,39}$/;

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

/**
 * The preflight: before any file is sent, only the keys and ids past commits name, so a large
 * history sends files only for the few keys Sore Spot knows. At most this many a request.
 */
export const MAX_PREFLIGHT_IDS = 2000;

export interface BridgeBackfillKeysRequest {
  kind: 'backfill_keys';
  repository: string;
  /** Jira work item keys. */
  keys: string[];
  /** Other trackers' ids. */
  refs: string[];
}

/**
 * Which of the keys and ids name an open sore spot the pairing may speak of. Only what was
 * asked comes back: the Action keeps it to itself, and prints counts only.
 */
export interface BridgeBackfillKeysReply {
  kind: 'backfill_keys';
  asked: number;
  keys: string[];
  refs: string[];
}

const asRefs = (value: unknown): string[] => [
  ...new Set(
    (Array.isArray(value) ? value : [])
      .map((ref) => asText(ref, 40))
      .filter((ref) => REF.test(ref)),
  ),
];

export function toBackfillKeys(
  raw: Record<string, unknown>,
  repository: string,
): BridgeBackfillKeysRequest {
  const asked = [raw.keys, raw.refs].reduce<number>(
    (count, list) => count + (Array.isArray(list) ? list.length : 0),
    0,
  );
  if (asked > MAX_PREFLIGHT_IDS)
    throw new BridgeRequestError(`Ask about at most ${MAX_PREFLIGHT_IDS} keys a request.`);
  return { kind: 'backfill_keys', repository, keys: asKeys(raw.keys), refs: asRefs(raw.refs) };
}
