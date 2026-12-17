// @ts-check
/**
 * Modes "fix-files" and "deployment": a merged pull request's files, and a deployment this
 * run finished. Neither ever fails the workflow: a deploy that succeeded stays succeeded, and
 * what Sore Spot could not take is said as a warning.
 */
import { BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { knownRepository } from './context.mjs';
import { changeOf } from './files.mjs';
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
 * Whether a title undoes a change: git's `Revert "..."`, once or an odd number of times (a
 * revert of a revert puts the change back, as git's `Reapply "..."` does). Undefined when the
 * title says neither.
 * @param {string} title
 * @returns {boolean | undefined}
 */
function titleReverts(title) {
  if (/^Reapply "/.test(title)) return false;
  const depth = (title.match(/^(?:Revert ")+/)?.[0].length ?? 0) / 'Revert "'.length;
  return depth > 0 ? depth % 2 === 1 : undefined;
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
 * True when a text undoes a change: a commit whose subject is git's `Revert "..."`, or whose
 * body says "This reverts commit"; the merge commit of a pull request that reverts (its title,
 * the line after the subject, else its branch `revert-12-...`); and that pull request's own
 * title. A revert of a revert, or git's `Reapply "..."`, puts the change back: not a revert.
 * @param {string | undefined | null} text
 * @returns {boolean}
 */
export function isRevert(text) {
  const [subject = '', ...body] = (text ?? '').split('\n').map((line) => line.trim());
  const merge = MERGE.exec(subject);
  if (merge) return titleReverts(body.find(Boolean) ?? '') ?? isRevertBranch(merge[1]);
  return titleReverts(subject) ?? /^This reverts commit [0-9a-f]{7,40}/m.test(text ?? '');
}

/**
 * A text that undoes a change when it reads as one.
 * @param {string | undefined} text
 */
const said = (text) => ({ text, revert: isRevert(text) });

/**
 * A branch that undoes a change when GitHub named it so.
 * @param {string | undefined} branch
 */
const onBranch = (branch) => ({ text: branch, revert: isRevertBranch(branch) });

/**
 * A pull request's title and branch.
 * @param {{ title?: string; head?: { ref?: string } } | undefined} pull
 */
const pullTexts = (pull) => [said(pull?.title), onBranch(pull?.head?.ref)];

/**
 * Where a deployment's work items are named, oldest first: the pull request or the workflow
 * run, then the pushed commits as GitHub lists them (oldest first), and the newest, the head
 * commit, last. Each text says whether it undoes a change.
 * @param {import('./types').GitHubEvent} event
 * @returns {Array<{ text: string | undefined; revert: boolean }>}
 */
export const eventTexts = (event) => [
  ...pullTexts(event.pull_request),
  said(event.workflow_run?.display_title),
  onBranch(event.workflow_run?.head_branch),
  ...(event.commits ?? []).map((commit) => said(commit.message)),
  said(event.head_commit?.message),
];

/**
 * The keys these texts name, split by their last mention: deployed, or reverted. A key named,
 * then reverted, is out of production; reverted, then named again or reapplied, is back in.
 * @param {ReadonlyArray<{ text: string | undefined; revert: boolean }>} texts In order, oldest first.
 */
export function deployedKeys(texts) {
  /** @type {Map<string, boolean>} */
  const reverted = new Map();
  for (const { text, revert } of texts)
    for (const key of keysIn([text])) {
      reverted.delete(key);
      reverted.set(key, revert);
    }
  const keys = [...reverted.keys()];
  return {
    keys: keys.filter((key) => !reverted.get(key)),
    revertedOnly: keys.filter((key) => reverted.get(key)),
  };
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
  const { inputs, event, gh, run } = deps;
  if (inputs.keys.length) return { keys: inputs.keys, revertedOnly: [] };
  const named = forState(deployedKeys(eventTexts(event)), inputs.state);
  if (named.keys.length || named.revertedOnly.length) return named;
  try {
    const pulls = await gh.pullsOfCommit(run.repository, run.sha);
    return forState(deployedKeys(pulls.flatMap(pullTexts)), inputs.state);
  } catch {
    return { keys: [], revertedOnly: [] };
  }
}

/**
 * Counts only: a workflow's log may be public, and a key Sore Spot knows names an incident.
 * @param {number} count
 */
const revertedLine = (count) =>
  `Sore Spot: ${plural(count, 'work item')} ${count === 1 ? 'is' : 'are'} named only in revert commits, so ${count === 1 ? 'it was' : 'they were'} not reported as deployed. If a revert takes back a deployment Sore Spot healed on, report a rollback: state rolled_back, with rollback-of-run.`;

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
  if (inputs.state === 'rolled_back' && !inputs.rollbackOf)
    return 'A rollback names the run whose deployment it takes back: set "rollback-of-run".';
  return undefined;
}

/**
 * @param {Deps} deps
 * @returns {Promise<number>}
 */
export async function deployment(deps) {
  const { inputs, run, log } = deps;
  const problem = stateProblem(inputs);
  if (problem) {
    log.error(problem);
    return 1;
  }
  const { keys, revertedOnly } = await deploymentKeys(deps);
  if (revertedOnly.length) log.notice(revertedLine(revertedOnly.length));
  if (keys.length === 0) {
    if (revertedOnly.length) return 0;
    log.warning(
      'No Jira work item key was found for this deployment. Set "keys". Nothing was sent.',
    );
    return 0;
  }
  const batches = keyBatches(keys);
  if (batches.length > 1)
    log.info(`Sore Spot: ${plural(keys.length, 'work item')} sent in ${batches.length} requests.`);
  /** @type {import('./types').DeploymentReply[]} */
  const replies = [];
  for (const batch of batches) {
    const request = deploymentRequest({
      run,
      repository: knownRepository(deps),
      keys: batch,
      state: inputs.state,
      environment: {
        name: inputs.environment,
        type: environmentType(inputs.environment, inputs.environmentType),
      },
      rollbackOf: inputs.rollbackOf,
    });
    // Each batch is its own signed request: one refused or lost batch leaves the others sent.
    await send(deps, request, (reply) => {
      replies.push(reply);
      return [];
    });
  }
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
