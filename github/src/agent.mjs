// @ts-check
/**
 * Whether a coding agent made a pull request: the label "agent", or a Co-authored-by trailer on
 * its head commit naming a known coding agent. Then the check is an agent's, and a sore spot at
 * a "hands off" level holds the merge. A name only mentioned in the message, or a person as
 * co-author, does not count. GitHub refusing the commit reads as a person's: the check goes on.
 */

/** The coding agents known by the name or address their trailer gives. */
const AGENTS = /\b(claude|copilot|cursor|devin|codex|aider|gemini|jules|openhands|sweep)\b/i;

const TRAILER = /^co-authored-by:(.*)$/gim;

/**
 * @param {string} message
 * @returns {boolean}
 */
export const namesAnAgent = (message) =>
  [...message.matchAll(TRAILER)].some((trailer) => AGENTS.test(trailer[1] ?? ''));

/**
 * @param {import('./types').PullRequest} pullRequest
 * @returns {boolean}
 */
const labelled = (pullRequest) =>
  (pullRequest.labels ?? []).some((label) => label?.name?.trim().toLowerCase() === 'agent');

/**
 * @param {import('./modes.mjs').Deps} deps
 * @param {string} repository
 * @param {import('./types').PullRequest} pullRequest
 * @returns {Promise<boolean>}
 */
export async function byAgent(deps, repository, pullRequest) {
  if (labelled(pullRequest)) return true;
  const sha = pullRequest.head?.sha;
  if (!sha) return false;
  try {
    return namesAnAgent(await deps.gh.commitMessage(repository, sha));
  } catch (error) {
    deps.log.warning(
      `Sore Spot could not read the head commit, so it counts this pull request as a person’s. (${error instanceof Error ? error.message : String(error)})`,
    );
    return false;
  }
}
