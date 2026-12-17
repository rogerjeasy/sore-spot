// @ts-check
/**
 * Which work items a deployment shipped, and which it took back. A key counts only where it
 * names the change: a merged pull request's title or branch, or, for a commit with no pull
 * request, the start of its subject. "WMR-110: raise the pool (see WMR-6)" shipped WMR-110
 * alone. A change whose title or subject opens with "Revert", "Back out", "Undo" or "Roll
 * back" takes its keys back; the newest mention of a key decides.
 */
import { keysIn, leadingKeys } from './keys.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */

/** A word that opens a subject undoing a change: git's `Revert "..."`, "Back out", "Undo". */
const REVERT_WORD = /^(?:revert|back[ -]?out|undo|roll[ -]?back)\b[:\s]*"?/i;
/** Git's `Reapply "..."`: a revert of a revert, which puts the change back. */
const REAPPLY_WORD = /^reapply\b[:\s]*"?/i;

/**
 * A subject with the words that undo or redo a change taken off its front, and how many undo
 * it: `Revert "Revert "WMR-6 fix""` is "WMR-6 fix"..., undone twice.
 * @param {string} subject
 */
function unwrap(subject) {
  let rest = subject.trim();
  let undone = 0;
  let said = false;
  for (;;) {
    const revert = REVERT_WORD.exec(rest);
    const reapply = revert ? undefined : REAPPLY_WORD.exec(rest);
    const match = revert ?? reapply;
    if (!match) return { rest, undone, said };
    if (revert) undone += 1;
    said = true;
    rest = rest.slice(match[0].length).trim();
  }
}

/**
 * Whether a title undoes a change: it opens with "Revert", "Back out", "Undo" or "Roll back",
 * an odd number of times (a revert of a revert puts the change back, as git's `Reapply "..."`
 * does). Undefined when the title says neither.
 * @param {string} title
 * @returns {boolean | undefined}
 */
function titleReverts(title) {
  const { undone, said } = unwrap(title);
  return said ? undone % 2 === 1 : undefined;
}

/**
 * Whether a branch is one GitHub's Revert button made: `revert-12-...`, an odd number of times.
 * @param {string | undefined} branch
 * @returns {boolean}
 */
function isRevertBranch(branch) {
  const prefixes = (branch ?? '').match(/^(?:revert-\d+-)+/)?.[0].match(/revert-\d+-/g) ?? [];
  return prefixes.length % 2 === 1;
}

/** GitHub's merge commit: "Merge pull request #13 from acme/revert-12-fix", then its title. */
const MERGE = /^Merge pull request #\d+ from [^/\s]+\/(\S+)/;

/**
 * A merge commit's pull request, as its message says: the title on the line after the subject,
 * and the branch. Undefined for any other commit.
 * @param {string} message
 * @returns {{ title: string; head: { ref: string } } | undefined}
 */
function mergedPullOf(message) {
  const [subject = '', ...body] = message.split('\n').map((line) => line.trim());
  const merge = MERGE.exec(subject);
  return merge ? { title: body.find(Boolean) ?? '', head: { ref: merge[1] ?? '' } } : undefined;
}

/**
 * True when a text undoes a change: a commit whose subject opens with "Revert", "Back out",
 * "Undo" or "Roll back", or whose body says "This reverts commit"; the merge commit of a pull
 * request that reverts (its title, the line after the subject, else its branch `revert-12-...`);
 * and that pull request's own title. A revert of a revert, or git's `Reapply "..."`, puts the
 * change back: not a revert.
 * @param {string | undefined | null} text
 * @returns {boolean}
 */
export function isRevert(text) {
  const message = text ?? '';
  const pull = mergedPullOf(message);
  if (pull) return titleReverts(pull.title) ?? isRevertBranch(pull.head.ref);
  const subject = message.split('\n')[0] ?? '';
  return titleReverts(subject) ?? /^This reverts commit [0-9a-f]{7,40}/m.test(message);
}

/**
 * The keys a change names and whether it undoes them.
 * @typedef {{ keys: string[]; revert: boolean }} Source
 */

/**
 * A merged pull request: every key of its title and its branch, as Jira reads them.
 * @param {{ title?: string; head?: { ref?: string } } | undefined} pull
 * @returns {Source}
 */
const pullSource = (pull) => ({
  keys: keysIn([pull?.title, pull?.head?.ref]),
  revert: titleReverts(pull?.title ?? '') ?? isRevertBranch(pull?.head?.ref),
});

/**
 * A commit with no pull request found: a merge commit names its pull request; any other names
 * only the keys its subject opens with, past a "Revert" or "Back out". A key mentioned further
 * on, or in the body, names nothing: "WMR-110: raise the pool (see WMR-6)" shipped WMR-110.
 * @param {string | undefined} message
 * @returns {Source}
 */
function commitSource(message) {
  const text = message ?? '';
  const pull = mergedPullOf(text);
  if (pull) return pullSource(pull);
  return { keys: leadingKeys(unwrap(text.split('\n')[0] ?? '').rest), revert: isRevert(text) };
}

/**
 * The commits a deployment shipped, oldest first: the pushed ones, else the head commit, else
 * the commit a workflow_run ran on, else this run's own.
 * @param {import('./types').GitHubEvent} event
 * @param {string} sha
 * @returns {Array<{ id?: string; message?: string }>}
 */
function commitsOf(event, sha) {
  if (event.commits?.length) return event.commits;
  if (event.head_commit) return [event.head_commit];
  const run = event.workflow_run;
  if (run) return [{ id: run.head_sha, message: run.display_title }];
  return [{ id: sha }];
}

/**
 * What the event says without asking GitHub, oldest first: the pull request, else each commit
 * read as one with no pull request.
 * @param {import('./types').GitHubEvent} event
 * @param {string} [sha]
 * @returns {Source[]}
 */
export const eventSources = (event, sha = '') =>
  event.pull_request
    ? [pullSource(event.pull_request)]
    : commitsOf(event, sha).map((commit) => commitSource(commit.message));

/**
 * What each shipped commit names, oldest first: the merged pull requests GitHub says it came
 * from, else its own subject. A commit GitHub cannot be asked about is read by its subject.
 * @param {Deps} deps
 * @returns {Promise<Source[]>}
 */
export async function deploymentSources(deps) {
  const { event, gh, run } = deps;
  if (event.pull_request) return [pullSource(event.pull_request)];
  /** @type {Source[]} */
  const sources = [];
  for (const commit of commitsOf(event, run.sha)) {
    /** @type {Array<import('./types').PullRequest>} */
    let pulls = [];
    if (commit.id)
      try {
        pulls = (await gh.pullsOfCommit(run.repository, commit.id)).filter(
          (pull) => pull.merged_at !== null,
        );
      } catch {
        pulls = [];
      }
    sources.push(...(pulls.length ? pulls.map(pullSource) : [commitSource(commit.message)]));
  }
  return sources;
}

/**
 * The keys these sources name, split by their last mention: deployed, or reverted. A key named,
 * then reverted, is out of production; reverted, then named again or reapplied, is back in.
 * @param {ReadonlyArray<Source>} sources In order, oldest first.
 */
export function deployedKeys(sources) {
  /** @type {Map<string, boolean>} */
  const reverted = new Map();
  for (const { keys, revert } of sources)
    for (const key of keys) {
      reverted.delete(key);
      reverted.set(key, revert);
    }
  const keys = [...reverted.keys()];
  return {
    keys: keys.filter((key) => !reverted.get(key)),
    revertedOnly: keys.filter((key) => reverted.get(key)),
  };
}
