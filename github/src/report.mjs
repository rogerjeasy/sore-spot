// @ts-check
/**
 * Modes "fix-files" and "deployment": a merged pull request's files, and a deployment this
 * run finished. Neither ever fails the workflow: a deploy that succeeded stays succeeded, and
 * what Sore Spot could not take is said as a warning.
 */
import { BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { knownRepository } from './context.mjs';
import { changeOf } from './files.mjs';
import { deployedKeys, deploymentSources } from './deployed.mjs';
import { keysIn, MAX_KEYS } from './keys.mjs';
import { deploymentRequest, environmentType, fixFilesRequest } from './requests.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */

/**
 * "1 file", "2 files"
 * @param {number} count
 * @param {string} one
 */
const plural = (count, one) => `${count} ${count === 1 ? one : `${one}s`}`;

/**
 * Sends, and says what came back; a refusal or an unreachable bridge is a warning.
 * @param {Deps} deps
 * @param {object} request
 * @param {(reply: any) => string[]} say
 */
async function send(deps, request, say) {
  try {
    const lines = say(await deps.bridge(request));
    for (const line of lines) deps.log.info(line);
    deps.summary(lines.join('\n\n'));
  } catch (error) {
    if (!(error instanceof BridgeUnreachable || error instanceof BridgeRefused)) throw error;
    const detail = error instanceof BridgeUnreachable && error.detail ? ` (${error.detail})` : '';
    deps.log.warning(`${error.message}${detail} Nothing was recorded.`);
  }
  return 0;
}

/**
 * @param {Deps} deps
 * @returns {Promise<number>}
 */
export async function fixFiles(deps) {
  const { event, inputs, run, gh, log } = deps;
  const pullRequest = event.pull_request;
  if (!pullRequest?.merged) {
    log.notice('Mode "fix-files" runs when a pull request is merged. Nothing was sent.');
    return 0;
  }
  const keys = inputs.keys.length
    ? inputs.keys
    : keysIn([pullRequest.title, pullRequest.head?.ref]);
  if (keys.length === 0) {
    log.notice('No Jira work item is named in the title or the branch. Nothing was sent.');
    return 0;
  }
  const change = changeOf(await gh.listFiles(run.repository, pullRequest.number));
  if (change.kept.length === 0) return 0;
  const request = fixFilesRequest({
    repository: knownRepository(deps),
    pullRequest,
    change,
    keys,
  });
  return send(deps, request, (/** @type {import('./types').FixFilesReply} */ reply) => [
    `Sore Spot: ${plural(reply.proposed, 'file')} proposed to ${plural(reply.soreSpots, 'sore spot')}, for the incident's owner to approve.`,
  ]);
}

/**
 * The keys to report. A rollback reports the keys its revert names too: undoing them is what
 * it says.
 * @param {{ keys: string[]; revertedOnly: string[] }} named
 * @param {string} state
 */
const forState = (named, state) =>
  state === 'rolled_back'
    ? { keys: [...named.keys, ...named.revertedOnly], revertedOnly: [] }
    : named;

/**
 * @param {Deps} deps
 * @returns {Promise<{ keys: string[]; revertedOnly: string[] }>}
 */
async function deploymentKeys(deps) {
  const { inputs } = deps;
  if (inputs.keys.length) return { keys: inputs.keys, revertedOnly: [] };
  return forState(deployedKeys(await deploymentSources(deps)), inputs.state);
}

/**
 * Counts only: a workflow's log may be public, and a key Sore Spot knows names an incident.
 * @param {number} count
 */
const revertedLine = (count) =>
  `Sore Spot: ${plural(count, 'work item')} ${count === 1 ? 'is' : 'are'} named only in revert commits: reported as rolled back, so a sore spot healed on ${count === 1 ? 'its' : 'their'} deployment opens again.`;

/**
 * What came back, in plain lines for the log and the job summary.
 * @param {import('./types').DeploymentReply} reply
 */
export const deploymentLines = (reply) => [
  `Sore Spot: ${reply.recorded} of ${plural(reply.followUps, 'follow-up')} recorded from this run; ${reply.already} already recorded, ${reply.refused} refused. ${plural(reply.changed, 'sore spot')} changed state.`,
  ...reply.notes,
];

/** @param {import('./context.mjs').Inputs} inputs */
function stateProblem(inputs) {
  if (inputs.state !== 'successful' && inputs.state !== 'rolled_back')
    return 'The input "state" is successful or rolled_back.';
  return undefined;
}

/**
 * The requests for these keys in one state, ten keys each. A rollback names the run it takes
 * back only when the workflow said so; else Sore Spot takes back this repository's latest
 * report for each key.
 * @param {Deps} deps
 * @param {string[]} keys
 * @param {string} state
 */
function requestsFor(deps, keys, state) {
  const { inputs, run } = deps;
  return keyBatches(keys).map((batch) =>
    deploymentRequest({
      run,
      repository: knownRepository(deps),
      keys: batch,
      state,
      environment: {
        name: inputs.environment,
        type: environmentType(inputs.environment, inputs.environmentType),
      },
      rollbackOf: inputs.rollbackOf,
    }),
  );
}

/**
 * @param {Deps} deps
 * @returns {Promise<number>}
 */
export async function deployment(deps) {
  const { inputs, log } = deps;
  const problem = stateProblem(inputs);
  if (problem) {
    log.error(problem);
    return 1;
  }
  const { keys, revertedOnly } = await deploymentKeys(deps);
  if (revertedOnly.length) log.notice(revertedLine(revertedOnly.length));
  if (keys.length === 0 && revertedOnly.length === 0) {
    log.warning(
      'No Jira work item key was found for this deployment. Set "keys". Nothing was sent.',
    );
    return 0;
  }
  // A key named only by reverts was taken back: reported so, its sore spot opens again.
  const requests = [
    ...requestsFor(deps, keys, inputs.state),
    ...requestsFor(deps, revertedOnly, 'rolled_back'),
  ];
  if (requests.length > 1)
    log.info(
      `Sore Spot: ${plural(keys.length + revertedOnly.length, 'work item')} sent in ${requests.length} requests.`,
    );
  /** @type {import('./types').DeploymentReply[]} */
  const replies = [];
  for (const request of requests)
    // Each request is signed on its own: one refused or lost leaves the others sent.
    await send(deps, request, (reply) => {
      replies.push(reply);
      return [];
    });
  if (replies.length === 0) return 0;
  const lines = deploymentLines(sumOf(replies));
  for (const line of lines) log.info(line);
  deps.summary(lines.join('\n\n'));
  return 0;
}

/**
 * The bridge reads at most MAX_KEYS keys a request, so a release that ships more goes in
 * batches of that size: cutting the list would leave every follow-up past the tenth unhealed.
 * @param {ReadonlyArray<string>} keys
 * @returns {string[][]}
 */
export function keyBatches(keys) {
  /** @type {string[][]} */
  const batches = [];
  for (let start = 0; start < keys.length; start += MAX_KEYS)
    batches.push(keys.slice(start, start + MAX_KEYS));
  return batches;
}

/**
 * The replies of every batch, as one.
 * @param {ReadonlyArray<import('./types').DeploymentReply>} replies
 * @returns {import('./types').DeploymentReply}
 */
function sumOf(replies) {
  /** @param {'followUps' | 'recorded' | 'already' | 'refused' | 'changed'} field */
  const total = (field) => replies.reduce((sum, reply) => sum + (reply[field] ?? 0), 0);
  return {
    kind: 'deployment',
    followUps: total('followUps'),
    recorded: total('recorded'),
    already: total('already'),
    refused: total('refused'),
    changed: total('changed'),
    notes: replies.flatMap((reply) => reply.notes ?? []),
  };
}
