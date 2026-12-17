// @ts-check
/**
 * Mode "check", on a pull request: ask Sore Spot about the files it changes, write or update
 * one comment with the cards, and fail the step while the check does not pass, so a required
 * status check holds the merge.
 *
 * It fails closed: when Sore Spot refuses the request, the check fails; when Sore Spot cannot be
 * reached, it fails too, unless the workflow sets `fail-open: true`. Either way the comment says
 * plainly that nothing was checked.
 *
 * With `wait-for-confirmation`, a check whose answers are given and wait only for a person to
 * confirm them in Jira keeps asking for a while, and passes by itself once one does (wait.mjs).
 */
import { BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { checkComment, leadOf, notCheckedComment, MARKER, worthAComment } from './comment.mjs';
import { knownRepository } from './context.mjs';
import { changeOf } from './files.mjs';
import { checkRequest } from './requests.mjs';
import { waitForConfirmation, worthWaiting } from './wait.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */
/** @typedef {import('./comment.mjs').CommentContext} CommentContext */
/** @typedef {import('./types').CheckReply} CheckReply */

/**
 * What the check says: the comment, the step's result and its outputs.
 * @typedef {object} Said
 * @property {string} body
 * @property {boolean} passes
 * @property {string} outcome
 * @property {string} summary
 * @property {boolean} worth
 * @property {CheckReply} [reply]
 */

/**
 * @param {CheckReply} reply
 * @param {CommentContext} context
 * @returns {Said}
 */
const saidOf = (reply, context) => ({
  body: checkComment(reply, context),
  passes: reply.passes,
  outcome: reply.outcome,
  summary: leadOf(reply),
  worth: worthAComment(reply),
  reply,
});

/**
 * @param {Deps} deps
 * @param {() => Promise<CheckReply>} askBridge
 * @param {CommentContext} context
 * @returns {Promise<Said>}
 */
async function ask(deps, askBridge, context) {
  try {
    return saidOf(await askBridge(), context);
  } catch (error) {
    if (!(error instanceof BridgeUnreachable || error instanceof BridgeRefused)) throw error;
    return notChecked(deps, error, context);
  }
}

/**
 * Nothing was checked: said plainly, and the check fails unless the workflow chose to pass it.
 * A refusal always fails: Sore Spot read the request and said no.
 * @param {Deps} deps
 * @param {BridgeUnreachable | BridgeRefused} error
 * @param {CommentContext} context
 * @returns {Said}
 */
function notChecked(deps, error, context) {
  const passes = error instanceof BridgeUnreachable && deps.inputs.failOpen;
  const detail = error instanceof BridgeUnreachable && error.detail ? ` (${error.detail})` : '';
  // The details go to the job log only. They never name the bridge's address.
  deps.log.warning(`${error.message}${detail} Nothing was checked.`);
  const body = notCheckedComment(error.message, passes, context);
  const summary = `Sore Spot: nothing was checked. ${error.message}`;
  return { body, passes, outcome: 'not_checked', summary, worth: true };
}

/**
 * One comment per pull request: written when there is something to say, updated after.
 * @param {Deps} deps
 * @param {number} number
 * @param {{ body: string; worth: boolean }} said
 */
async function comment(deps, number, said) {
  const { gh, run, log } = deps;
  try {
    const existing = await gh.findComment(run.repository, number, MARKER);
    if (!said.worth && !existing) return;
    await gh.writeComment(run.repository, number, said.body, existing);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    log.warning(
      `The Sore Spot comment could not be written (${why}). The workflow needs "pull-requests: write"; a pull request from a fork gets a read-only token.`,
    );
  }
}

/**
 * When only a confirmation is missing and the workflow asks to wait: the comment says the check
 * waits, then the check asks again until a person confirms or the time runs out.
 * @param {Deps} deps
 * @param {number} number
 * @param {{ said: Said; askBridge: () => Promise<CheckReply>; context: CommentContext }} first
 * @returns {Promise<Said>}
 */
async function afterWaiting(deps, number, { said, askBridge, context }) {
  if (!worthWaiting(deps, said.reply)) return said;
  const minutes = deps.inputs.waitForConfirmation;
  await comment(deps, number, said);
  const waited = await waitForConfirmation(deps, { reply: said.reply, ask: askBridge });
  const wait = waited.stopped ? undefined : { minutes, ranOut: waited.ranOut };
  return saidOf(waited.reply, { ...context, wait });
}

/**
 * @param {Deps} deps
 * @returns {Promise<number>} The step's exit code.
 */
export async function check(deps) {
  const { event, inputs, run, gh, log } = deps;
  const pullRequest = event.pull_request;
  if (!pullRequest) {
    log.notice('Mode "check" runs on pull_request events. Nothing was checked.');
    return 0;
  }
  const files = await gh.listFiles(run.repository, pullRequest.number);
  const change = changeOf(files);
  const request = checkRequest({
    repository: knownRepository(deps),
    pullRequest,
    change,
    workItemKey: inputs.keys[0],
  });
  /** @type {CommentContext} */
  const context = {
    repository: run.repository,
    sha: pullRequest.head?.sha ?? run.sha,
    fileCount: files.length,
    ...(inputs.waitForConfirmation ? { wait: { minutes: inputs.waitForConfirmation } } : {}),
  };
  /** @returns {Promise<CheckReply>} */
  const askBridge = () => deps.bridge(request);
  const first = await ask(deps, askBridge, context);
  const said = await afterWaiting(deps, pullRequest.number, { said: first, askBridge, context });
  await comment(deps, pullRequest.number, said);
  deps.setOutput('passes', String(said.passes));
  deps.setOutput('outcome', said.outcome);
  deps.summary(said.body.replace(MARKER, '').trim());
  if (said.passes) return 0;
  log.error(said.summary);
  return 1;
}
