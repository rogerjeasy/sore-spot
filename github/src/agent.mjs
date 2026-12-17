// @ts-check
/**
 * Whether a coding agent made a pull request: the label "agent", or a Co-authored-by trailer on
 * any of its commits naming a known coding agent. Then the check is an agent's, and a sore spot
 * at a "hands off" level holds the merge. A name only mentioned in a message, or a person as
 * co-author, does not count.
 *
 * It fails closed: when GitHub will not list the commits, or lists fewer than the pull request
 * has, an unread commit may name an agent, so the answer is "unknown", and Sore Spot holds the
 * change as an agent's wherever the level is hands off.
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
 * @returns {Promise<boolean | 'unknown'>}
 */
export async function byAgent(deps, repository, pullRequest) {
  if (labelled(pullRequest)) return true;
  try {
    const commits = await deps.gh.pullCommits(repository, pullRequest.number);
    if (commits.some((each) => namesAnAgent(String(each.commit?.message ?? '')))) return true;
    if (typeof pullRequest.commits === 'number' && pullRequest.commits > commits.length) {
      deps.log.warning(
        `This pull request has ${pullRequest.commits} commits, more than GitHub lists, so Sore Spot cannot tell whether a coding agent made it: at "hands off" only a person may merge it.`,
      );
      return 'unknown';
    }
    return false;
  } catch (error) {
    deps.log.warning(
      `Sore Spot could not read this pull request's commits, so it cannot tell whether a coding agent made it: at "hands off" only a person may merge it. (${error instanceof Error ? error.message : String(error)})`,
    );
    return 'unknown';
  }
}
