/**
 * What a pull request changes, read from Bitbucket as the app: its paths, its renames, the
 * Jira work item it names, and its author. Jira never sees which files a change touched;
 * this is the one place Sore Spot learns it automatically.
 */
import api, { route, routeFromAbsolute } from '@forge/api';
import type { Route } from '@forge/api';
import type { BridgeRename } from '../../../src/shared/bridge/protocol';

export interface PullRequestRef {
  workspaceId: string;
  repositoryId: string;
  pullRequestId: number;
}

export interface PullRequestChange {
  repository: string;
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
}

interface PullRequest {
  title?: string;
  links?: { html?: { href?: string } };
  author?: { account_id?: string };
  source?: { branch?: { name?: string } };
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

const MAX_PAGES = 10;
const WORK_ITEM_KEY = /\b([A-Z][A-Z0-9_]{0,9}-[1-9]\d*)\b/;
const WORK_ITEM_KEYS = new RegExp(WORK_ITEM_KEY.source, 'g');

async function getJson<T>(path: Route): Promise<T> {
  const response = await api.asApp().requestBitbucket(path);
  if (!response.ok) throw new Error(`Bitbucket answered ${response.status}.`);
  return (await response.json()) as T;
}

async function readDiff(ref: PullRequestRef): Promise<DiffEntry[]> {
  const entries: DiffEntry[] = [];
  let page = await getJson<DiffPage>(
    route`/2.0/repositories/${ref.workspaceId}/${ref.repositoryId}/pullrequests/${ref.pullRequestId}/diffstat`,
  );
  for (let read = 1; ; read++) {
    entries.push(...(page.values ?? []));
    if (!page.next || read >= MAX_PAGES) return entries;
    page = await getJson<DiffPage>(routeFromAbsolute(page.next));
  }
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

export async function readChange(ref: PullRequestRef): Promise<PullRequestChange> {
  const [pullRequest, entries] = await Promise.all([
    getJson<PullRequest>(
      route`/2.0/repositories/${ref.workspaceId}/${ref.repositoryId}/pullrequests/${ref.pullRequestId}`,
    ),
    readDiff(ref),
  ]);
  return {
    repository: pullRequest.destination?.repository?.full_name ?? ref.repositoryId,
    paths: pathsOf(entries),
    renames: renamesOf(entries),
    workItemKey: workItemKeyOf(pullRequest),
    authorAccountId: pullRequest.author?.account_id,
    title: pullRequest.title ?? '',
    link: pullRequest.links?.html?.href,
    workItemKeys: workItemKeysOf(pullRequest),
    keptPaths: keptPathsOf(entries),
  };
}
