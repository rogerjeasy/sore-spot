// @ts-check
/**
 * Whether a coding agent made a pull request: the label "agent"; a known agent's account
 * opening it; or, on any of its commits, a known agent as author or committer (by account, or
 * by the name and address it signs with), or a Co-authored-by trailer naming one
 * (agentNames.mjs). Then the check is an agent's, and a sore spot at a "hands off" level holds
 * the merge. A name only mentioned in a message, or a person as co-author, does not count.
 *
 * It fails closed: when GitHub will not list the commits, or lists fewer than the pull request
 * has, an unread commit may name an agent; and a bot Sore Spot does not know may be one. Then
 * the answer is "unknown", and Sore Spot holds the change as an agent's wherever the level is
 * hands off. Dependabot, Renovate and GitHub Actions are known not to be agents.
 */
import { isAgentLogin, isNotAnAgent, signedByAgent } from './agentNames.mjs';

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
 * A commit an agent wrote, pushed, or co-authored.
 * @param {import('./types').PullCommit} each
 */
const agentCommit = (each) =>
  isAgentLogin(each.author?.login) ||
  isAgentLogin(each.committer?.login) ||
  signedByAgent(each.commit?.author) ||
  signedByAgent(each.commit?.committer) ||
  namesAnAgent(String(each.commit?.message ?? ''));

/**
 * A bot opened it that is neither a known agent nor known automation.
 * @param {import('./types').PullRequest} pullRequest
 */
const unknownBot = (pullRequest) =>
  pullRequest.user?.type === 'Bot' && !isNotAnAgent(pullRequest.user.login);

/**
 * @param {import('./modes.mjs').Deps} deps
 * @param {string} repository
 * @param {import('./types').PullRequest} pullRequest
 * @returns {Promise<boolean | 'unknown'>}
 */
export async function byAgent(deps, repository, pullRequest) {
  if (labelled(pullRequest) || isAgentLogin(pullRequest.user?.login)) return true;
  try {
    const commits = await deps.gh.pullCommits(repository, pullRequest.number);
    if (commits.some(agentCommit)) return true;
    if (unknownBot(pullRequest)) {
      deps.log.warning(
        `This pull request was opened by ${pullRequest.user?.login}, a bot Sore Spot does not know, so it cannot tell whether a coding agent made it: at "hands off" only a person may merge it. Label it "agent", or ask for the bot to be added.`,
      );
      return 'unknown';
    }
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
