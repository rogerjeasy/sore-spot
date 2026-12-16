// @ts-check
/**
 * Mode "check", on a pull request: ask Sore Spot about the files it changes, write or update
 * one comment with the cards, and fail the step while the check does not pass, so a required
 * status check holds the merge. When Sore Spot cannot be asked, the check passes and says so.
 */
import { BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { checkComment, leadOf, notCheckedComment, MARKER, worthAComment } from './comment.mjs';
import { changeOf } from './files.mjs';
import { checkRequest } from './requests.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */

/**
 * @param {Deps} deps
 * @param {object} request
 * @param {{ repository: string; sha: string; fileCount: number }} context
 */
async function ask(deps, request, context) {
  try {
    /** @type {import('./types').CheckReply} */
    const reply = await deps.bridge(request);
    return {
      body: checkComment(reply, context),
      passes: reply.passes,
      outcome: reply.outcome,
      summary: leadOf(reply),
      worth: worthAComment(reply),
    };
  } catch (error) {
    if (!(error instanceof BridgeUnreachable || error instanceof BridgeRefused)) throw error;
    deps.log.warning(`${error.message} Nothing was checked, so the check passes.`);
    const body = notCheckedComment(error.message, context);
    return { body, passes: true, outcome: 'not_checked', summary: error.message, worth: true };
  }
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
    repository: run.repository,
    pullRequest,
    change,
    workItemKey: inputs.keys[0],
  });
  const context = {
    repository: run.repository,
    sha: pullRequest.head?.sha ?? run.sha,
    fileCount: files.length,
  };
  const said = await ask(deps, request, context);
  await comment(deps, pullRequest.number, said);
  deps.setOutput('passes', String(said.passes));
  deps.setOutput('outcome', said.outcome);
  deps.summary(said.body.replace(MARKER, '').trim());
  if (said.passes) return 0;
  log.error(said.summary);
  return 1;
}
