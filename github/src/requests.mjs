// @ts-check
/**
 * The three requests the action sends through the bridge. A GitHub user is not an Atlassian
 * account, so no request carries one: Sore Spot reads as the app, and every limited sore spot
 * takes its restricted form.
 */
import { pathBatches } from './batches.mjs';
import { MAX_KEYS, workItemKeyOf } from './keys.mjs';

/** Jira's environment types. Only production heals a sore spot. */
export const ENVIRONMENT_TYPES = ['production', 'staging', 'testing', 'development', 'unmapped'];

const PRODUCTION_NAMES = new Set(['production', 'prod', 'live']);

/**
 * The environment's type: as given, or production for an environment plainly named so.
 * Anything else is unmapped, and Sore Spot records nothing for it.
 * @param {string} name
 * @param {string} [type]
 * @returns {string}
 */
export function environmentType(name, type) {
  const given = (type ?? '').trim().toLowerCase();
  if (given) return ENVIRONMENT_TYPES.includes(given) ? given : 'unmapped';
  return PRODUCTION_NAMES.has(name.trim().toLowerCase()) ? 'production' : 'unmapped';
}

/**
 * @param {object} what
 * @param {string} what.repository
 * @param {import('./types').PullRequest} what.pullRequest
 * @param {import('./types').Change} what.change
 * @param {string} [what.workItemKey] The key to use instead of the one in the title or branch.
 * @param {boolean | 'unknown'} [what.byAgent] A coding agent made it, or it cannot be told
 *   (agent.mjs): "hands off" holds either way.
 * @param {number} [what.batches] How many requests the check is sent in: one batch that passes
 *   never stands for the rest.
 * @param {number} [what.batch] Which of them this is, from 1: only the final batch of a head
 *   commit, with every batch of it passed, takes the pull request off the waiting list.
 */
export const checkRequest = ({
  repository,
  pullRequest,
  change,
  workItemKey,
  byAgent,
  batches = 1,
  batch,
}) => ({
  kind: 'check',
  repository,
  paths: change.paths,
  renames: change.renames,
  workItemKey: workItemKey ?? workItemKeyOf(pullRequest.title, pullRequest.head?.ref),
  // The author's login, so pressure counts distinct people; Sore Spot keeps only a hash of it.
  ...(pullRequest.user?.login ? { login: pullRequest.user.login } : {}),
  // Which pull request: an answer given while it waits stands for it alone.
  pullRequest: pullRequest.number,
  ...(pullRequest.head?.sha ? { headSha: pullRequest.head.sha } : {}),
  ...(byAgent ? { byAgent } : {}),
  batches,
  ...(batches > 1 && batch ? { batch } : {}),
});

/**
 * The check, in as many requests as its paths need: at most 500 paths each, the same work item
 * in every one. A small change is one request, as before.
 * @param {Parameters<typeof checkRequest>[0]} what
 */
export const checkRequests = (what) => {
  const all = pathBatches(what.change.paths, what.change.renames);
  return all.map((batch, index) =>
    checkRequest({
      ...what,
      change: { ...what.change, ...batch },
      batches: all.length,
      batch: index + 1,
    }),
  );
};

/**
 * A merged pull request's files, for the incident's owner to approve.
 * @param {object} what
 * @param {string} what.repository
 * @param {import('./types').PullRequest} what.pullRequest
 * @param {import('./types').Change} what.change
 * @param {string[]} what.keys
 */
export const fixFilesRequest = ({ repository, pullRequest, change, keys }) => ({
  kind: 'fix_files',
  repository,
  pullRequestId: pullRequest.number,
  title: pullRequest.title ?? '',
  link: pullRequest.html_url,
  keys: keys.slice(0, MAX_KEYS),
  paths: change.kept,
});

/**
 * The link to a run: where Jira's deployment record and Sore Spot's history point.
 * @param {import('./types').RunContext} run
 */
export const runLink = (run) => `${run.serverUrl}/${run.repository}/actions/runs/${run.runId}`;

/**
 * A deployment this run finished, or rolled back.
 * @param {object} what
 * @param {import('./types').RunContext} what.run
 * @param {string[]} what.keys
 * @param {string} what.state successful or rolled_back
 * @param {{ name: string; type: string }} what.environment
 * @param {number} [what.rollbackOf] For a rollback: the run whose deployment it takes back.
 * @param {string} [what.repository] The name Sore Spot knows the repository by, if not the run's.
 */
export const deploymentRequest = ({ run, keys, state, environment, rollbackOf, repository }) => ({
  kind: 'deployment',
  repository: repository || run.repository,
  keys: keys.slice(0, MAX_KEYS),
  state,
  environment,
  rollbackOf: state === 'rolled_back' ? rollbackOf : undefined,
  pipeline: {
    provider: 'GitHub Actions',
    // A fork or a mirror says where the run really was: Jira's record must not read as the original's.
    name: `workflow ${run.workflow}${repository && repository !== run.repository ? `, run in ${run.repository}` : ''}`,
    runId: run.runId,
    runNumber: run.runNumber,
    link: runLink(run),
  },
  commit: run.sha,
});
