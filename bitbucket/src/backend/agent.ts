/**
 * Whether a coding agent made a pull request, by the GitHub Action's own rules
 * (github/src/agentNames.mjs, read here as it is): a known agent's account opening it; or, on
 * any of its commits, a known agent as author (by account, or by the name and address it signs
 * with), or a Co-authored-by trailer naming one. Bitbucket has no labels, so there is no
 * "agent" label. A name only mentioned in a message, or a person as co-author, does not count.
 *
 * It fails closed: commits that cannot be read, or more pages of them than are read, may name an
 * agent; so may an app or team account Sore Spot does not know, opening the pull request or
 * committing to it (as the Action's unknownBot, github/src/agent.mjs). Then the answer is
 * "unknown", which Sore Spot holds as an agent's at "hands off". The automation known not to be
 * an agent is the Action's own list (NOT_AGENTS in agentNames.mjs).
 */
import {
  isAgentLogin,
  isNotAnAgent,
  namesAnAgent,
  signedByAgent,
} from '../../../github/src/agentNames.mjs';

/** A Bitbucket account: type is 'user' for a person; 'app_user' or 'team' otherwise. */
export interface Account {
  nickname?: string;
  type?: string;
}

/** One commit of a pull request, as Bitbucket's REST API gives it. */
export interface PullCommit {
  message?: string;
  /** raw: "Name <address>"; user: the Bitbucket account, when the address is one's. */
  author?: { raw?: string; user?: Account };
}

export interface CommitPage {
  values?: PullCommit[];
  next?: string;
}

/** At most this many pages of commits are read (Bitbucket's pages hold up to 100). */
export const MAX_COMMIT_PAGES = 5;

const RAW = /^\s*(.*?)\s*<([^>]*)>\s*$/;

/** "Claude <noreply@anthropic.com>": the name and the address a commit was signed with. */
function signatureOf(raw = ''): { name: string; email: string } {
  const match = RAW.exec(raw);
  return match ? { name: match[1] ?? '', email: match[2] ?? '' } : { name: raw, email: '' };
}

/** An account that is not a person's and is not known automation: it may be an agent. */
const unknownAccount = (account: Account | undefined): boolean =>
  account?.type !== undefined && account.type !== 'user' && !isNotAnAgent(account.nickname);

const agentCommit = (commit: PullCommit): boolean =>
  isAgentLogin(commit.author?.user?.nickname) ||
  signedByAgent(signatureOf(commit.author?.raw)) ||
  namesAnAgent(String(commit.message ?? ''));

/** Every commit, or undefined when more pages remain than are read. */
async function readCommits(
  first: () => Promise<CommitPage>,
  next: (url: string) => Promise<CommitPage>,
): Promise<PullCommit[] | undefined> {
  const commits: PullCommit[] = [];
  let page = await first();
  for (let read = 1; ; read++) {
    commits.push(...(page.values ?? []));
    if (!page.next) return commits;
    if (read >= MAX_COMMIT_PAGES) return undefined;
    page = await next(page.next);
  }
}

export async function agentOf(
  pullRequest: { author?: Account },
  first: () => Promise<CommitPage>,
  next: (url: string) => Promise<CommitPage>,
): Promise<boolean | 'unknown'> {
  if (isAgentLogin(pullRequest.author?.nickname)) return true;
  try {
    const commits = await readCommits(first, next);
    if (!commits) return 'unknown';
    if (commits.some(agentCommit)) return true;
    const accounts = [pullRequest.author, ...commits.map((commit) => commit.author?.user)];
    return accounts.some(unknownAccount) ? 'unknown' : false;
  } catch (error) {
    console.error('pull request commits not read', error instanceof Error ? error.message : error);
    return 'unknown';
  }
}
