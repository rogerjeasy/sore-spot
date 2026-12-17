/**
 * What a pull request changes, read from Bitbucket as the app: its paths, its renames, the
 * Jira work item it names, and its author. Jira never sees which files a change touched;
 * this is the one place Sore Spot learns it automatically.
 */
import api, { route, routeFromAbsolute } from '@forge/api';
import type { Route } from '@forge/api';
import type { BridgeRename } from '../../../src/shared/bridge/protocol';
import type { CommitPage } from './agent';
import { agentOf } from './agent';

export interface PullRequestRef {
  workspaceId: string;
  repositoryId: string;
  pullRequestId: number;
  /** The head commit the merge check event names, when it names one. */
  headSha?: string;
}

/**
 * A commit hash as Bitbucket gave it, lower case: 40 or 64 characters from an event or the
 * commit API, 12 from the pull request API. A short one is never compared: `fullSha` resolves
 * it first, so a confirmation always names the whole commit.
 */
export const commitHash = (hash: unknown): string | undefined =>
  typeof hash === 'string' && /^[0-9a-f]{12,64}$/i.test(hash) ? hash.toLowerCase() : undefined;

/** Whole hashes are 40 (SHA-1) or 64 (SHA-256) characters. */
export const isFullSha = (hash: string): boolean => hash.length === 40 || hash.length === 64;

export interface PullRequestChange {
  repository: string;
  /** The pull request's number in its repository. */
  pullRequestId: number;
  /** The commit checked: an agent's answer stands only for the commit a person confirmed. */
  headSha?: string;
  /** A coding agent made it; "unknown" when its commits could not all be read. */
  byAgent?: true | 'unknown';
  paths: string[];
  renames: BridgeRename[];
  workItemKey?: string;
  authorAccountId?: string;
  title: string;
  link?: string;
  /** Every work item key the title and the branch name, title first. */
  workItemKeys: string[];
  /** What the change left in place: the new path of a rename, never a deleted file. */
  keptPaths: string[];
  /** Bitbucket had more pages of files than are read: the change is not seen whole. */
  cut: boolean;
}

interface PullRequest {
  title?: string;
  links?: { html?: { href?: string } };
  author?: { account_id?: string; nickname?: string; type?: string };
  source?: { branch?: { name?: string }; commit?: { hash?: string } };
  destination?: { repository?: { full_name?: string } };
}

interface DiffEntry {
  status?: string;
  old?: { path?: string } | null;
  new?: { path?: string } | null;
}

interface DiffPage {
  values?: DiffEntry[];
  next?: string;
}

/** At most this many pages of the diffstat are read (Bitbucket's pages hold up to 500 files). */
export const MAX_PAGES = 10;
const WORK_ITEM_KEY = /\b([A-Z][A-Z0-9_]{0,9}-[1-9]\d*)\b/;
const WORK_ITEM_KEYS = new RegExp(WORK_ITEM_KEY.source, 'g');

async function getJson<T>(path: Route): Promise<T> {
  const response = await api.asApp().requestBitbucket(path);
  if (!response.ok) throw new Error(`Bitbucket answered ${response.status}.`);
  return (await response.json()) as T;
}

interface Diff {
  entries: DiffEntry[];
  /** Pages were left unread: some files of the change are not in entries. */
  cut: boolean;
}

/**
 * Reads the diffstat's pages, at most MAX_PAGES. Pages left unread are said, never dropped
 * silently: a check of part of a change must not pass for the whole.
 */
export async function readPages(
  first: DiffPage,
  next: (url: string) => Promise<DiffPage>,
): Promise<Diff> {
  const entries: DiffEntry[] = [];
  let page = first;
  for (let read = 1; ; read++) {
    entries.push(...(page.values ?? []));
    if (!page.next) return { entries, cut: false };
    if (read >= MAX_PAGES) return { entries, cut: true };
    page = await next(page.next);
  }
}

async function readDiff(ref: PullRequestRef): Promise<Diff> {
  const first = await getJson<DiffPage>(
    route`/2.0/repositories/${ref.workspaceId}/${ref.repositoryId}/pullrequests/${ref.pullRequestId}/diffstat`,
  );
  return readPages(first, (url) => getJson<DiffPage>(routeFromAbsolute(url)));
}

/** Every path the change touches: a renamed file touches both its old and new place. */
const pathsOf = (entries: readonly DiffEntry[]): string[] => [
  ...new Set(
    entries.flatMap((entry) => [entry.old?.path, entry.new?.path]).filter(Boolean) as string[],
  ),
];

const renamesOf = (entries: readonly DiffEntry[]): BridgeRename[] =>
  entries
    .filter((entry) => entry.status === 'renamed' && entry.old?.path && entry.new?.path)
    .map((entry) => ({ from: entry.old?.path ?? '', to: entry.new?.path ?? '' }));

const keptPathsOf = (entries: readonly DiffEntry[]): string[] => [
  ...new Set(
    entries
      .filter((entry) => entry.status !== 'removed')
      .map((entry) => entry.new?.path)
      .filter(Boolean) as string[],
  ),
];

const namedIn = (pullRequest: PullRequest): string[] => [
  pullRequest.title ?? '',
  pullRequest.source?.branch?.name ?? '',
];

/** The work item is named in the title first, as Jira itself reads it, then in the branch. */
const workItemKeyOf = (pullRequest: PullRequest): string | undefined =>
  namedIn(pullRequest)
    .map((text) => text.match(WORK_ITEM_KEY)?.[1])
    .find(Boolean);

/** By the same rule, every key named: a fix's pull request may name its incident and itself. */
const workItemKeysOf = (pullRequest: PullRequest): string[] => [
  ...new Set(namedIn(pullRequest).flatMap((text) => text.match(WORK_ITEM_KEYS) ?? [])),
];

/** Whether an agent made it: true, "unknown", or nothing for a person (agent.ts). */
async function agentFlag(
  ref: PullRequestRef,
  pullRequest: Promise<PullRequest>,
): Promise<{ byAgent?: true | 'unknown' }> {
  const commits = () =>
    getJson<CommitPage>(
      route`/2.0/repositories/${ref.workspaceId}/${ref.repositoryId}/pullrequests/${ref.pullRequestId}/commits`,
    );
  const next = (url: string) => getJson<CommitPage>(routeFromAbsolute(url));
  const made = await agentOf(await pullRequest, commits, next);
  return made === false ? {} : { byAgent: made };
}

/**
 * The whole hash of the pull request's head commit. An abbreviated one is resolved through the
 * commit API. One that cannot be resolved throws, so the merge is held: an answer is never
 * checked without the head it was confirmed at.
 */
export async function fullSha(
  ref: PullRequestRef,
  hash: string | undefined,
): Promise<string | undefined> {
  if (!hash || isFullSha(hash)) return hash;
  const commit = await getJson<{ hash?: string }>(
    route`/2.0/repositories/${ref.workspaceId}/${ref.repositoryId}/commit/${hash}`,
  );
  const whole = commitHash(commit.hash);
  if (whole && isFullSha(whole) && whole.startsWith(hash)) return whole;
  throw new Error(`Bitbucket did not name the whole head commit ${hash}.`);
}

export async function readChange(ref: PullRequestRef): Promise<PullRequestChange> {
  const read = getJson<PullRequest>(
    route`/2.0/repositories/${ref.workspaceId}/${ref.repositoryId}/pullrequests/${ref.pullRequestId}`,
  );
  const [pullRequest, { entries, cut }, agent] = await Promise.all([
    read,
    readDiff(ref),
    agentFlag(
      ref,
      read.catch(() => ({})),
    ),
  ]);
  const headSha = await fullSha(ref, ref.headSha ?? commitHash(pullRequest.source?.commit?.hash));
  return {
    repository: pullRequest.destination?.repository?.full_name ?? ref.repositoryId,
    pullRequestId: ref.pullRequestId,
    ...(headSha ? { headSha } : {}),
    ...agent,
    paths: pathsOf(entries),
    renames: renamesOf(entries),
    workItemKey: workItemKeyOf(pullRequest),
    authorAccountId: pullRequest.author?.account_id,
    title: pullRequest.title ?? '',
    link: pullRequest.links?.html?.href,
    workItemKeys: workItemKeysOf(pullRequest),
    keptPaths: keptPathsOf(entries),
    cut,
  };
}
