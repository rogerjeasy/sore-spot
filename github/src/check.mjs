// @ts-check
/**
 * Mode "check", on a pull request: ask Sore Spot about the files it changes, write or update
 * one comment with the cards, and fail the step while the check does not pass, so a required
 * status check holds the merge.
 *
 * It fails closed: when Sore Spot refuses the request (a 4xx, or a reply it cannot read), the
 * check fails. When no connection could be made, it fails too, unless the workflow sets
 * `fail-open: true`. A 5xx or no reply in time is followed by a small ping: answered, Sore Spot
 * is up and the check fails; only an unanswered ping lets `fail-open` pass it. Either way the
 * comment says plainly that nothing was checked.
 *
 * With `wait-for-confirmation`, a check whose answers are given and wait only for a person to
 * confirm them in Jira keeps asking for a while, and passes by itself once one does (wait.mjs).
 */
import { byAgent } from './agent.mjs';
import { BridgeRefused, BridgeSlow, BridgeUnreachable, UP_BUT_NOT_CHECKED } from './bridge.mjs';
import {
  checkComment,
  leadOf,
  narrows,
  notCheckedComment,
  MARKER,
  worthAComment,
} from './comment.mjs';
import { knownRepository } from './context.mjs';
import { changeOf } from './files.mjs';
import { combineCheckReplies } from './batches.mjs';
import { MAX_LISTED_FILES } from './github.mjs';
import { checkRequests } from './requests.mjs';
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
 * Whether Sore Spot answers a small signed ping. A refusal is an answer; only no connection, a
 * 5xx or no reply in time is not.
 * @param {Deps} deps
 */
async function answersPing(deps) {
  try {
    await deps.bridge({ kind: 'ping' });
    return true;
  } catch (error) {
    return !(error instanceof BridgeUnreachable);
  }
}

/**
 * Nothing was checked: said plainly, and the check fails unless the workflow chose to pass it.
 * A refusal always fails: Sore Spot read the request and said no. A 5xx or no reply in time
 * fails too when a ping shows Sore Spot is up: a change cannot slow Sore Spot into passing it.
 * @param {Deps} deps
 * @param {BridgeUnreachable | BridgeRefused} error
 * @param {CommentContext} context
 * @returns {Promise<Said>}
 */
async function notChecked(deps, error, context) {
  const up = error instanceof BridgeSlow && (await answersPing(deps));
  const why = up ? UP_BUT_NOT_CHECKED : error.message;
  const passes = !up && error instanceof BridgeUnreachable && deps.inputs.failOpen;
  const detail = error instanceof BridgeUnreachable && error.detail ? ` (${error.detail})` : '';
  // The details go to the job log only. They never name the bridge's address.
  deps.log.warning(`${error.message}${detail}${up ? ` ${why}` : ''} Nothing was checked.`);
  const body = notCheckedComment(why, passes, context);
  const summary = `Sore Spot: nothing was checked. ${why}`;
  return { body, passes, outcome: 'not_checked', summary, worth: true };
}

/**
 * One comment per pull request: written when there is something to say, updated after. When a
 * card narrows, an edit would leave its story in the comment's edit history, which anyone who
 * reads the pull request can open: the old comment is deleted, history and all, and a new one
 * written.
 * @param {Deps} deps
 * @param {number} number
 * @param {{ body: string; worth: boolean }} said
 */
async function comment(deps, number, said) {
  const { gh, run, log } = deps;
  try {
    const existing = await gh.findComment(run.repository, number, MARKER);
    if (!said.worth && !existing) return;
    if (existing && narrows(existing.body ?? '', said.body)) {
      await gh.deleteComment(run.repository, existing.id);
      await gh.writeComment(run.repository, number, said.body, undefined);
      return;
    }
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
 * @param {{ said: Said; askBridge: () => Promise<CheckReply>; context: CommentContext; requests: number }} first
 * @returns {Promise<Said>}
 */
async function afterWaiting(deps, number, { said, askBridge, context, requests }) {
  if (!worthWaiting(deps, said.reply)) return said;
  const minutes = deps.inputs.waitForConfirmation;
  await comment(deps, number, said);
  const waited = await waitForConfirmation(deps, { reply: said.reply, ask: askBridge, requests });
  const wait = waited.stopped ? undefined : { minutes, ranOut: waited.ranOut };
  return saidOf(waited.reply, { ...context, wait });
}

/**
 * GitHub lists at most 3,000 of a pull request's files. When it changes more, the rest cannot
 * be checked, and a check of part of it must not pass: it fails, and says why.
 * @param {import('./types').PullRequest} pullRequest
 * @param {number} listed
 * @returns {string | undefined}
 */
export function listCut(pullRequest, listed) {
  const total = pullRequest.changed_files;
  const cut = typeof total === 'number' ? total > listed : listed >= MAX_LISTED_FILES;
  if (!cut) return undefined;
  const count =
    typeof total === 'number'
      ? total.toLocaleString('en')
      : `more than ${listed.toLocaleString('en')}`;
  return `This pull request changes ${count} files, more than the ${MAX_LISTED_FILES.toLocaleString('en')} GitHub lists, so Sore Spot cannot see them all. Split it into smaller pull requests.`;
}

/**
 * @param {Deps} deps
 * @param {Said} said
 * @param {number} number
 * @returns {Promise<number>} The step's exit code.
 */
async function finish(deps, said, number) {
  await comment(deps, number, said);
  deps.setOutput('passes', String(said.passes));
  deps.setOutput('outcome', said.outcome);
  deps.summary(said.body.replace(MARKER, '').trim());
  if (said.passes) return 0;
  deps.log.error(said.summary);
  return 1;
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
  /** @type {CommentContext} */
  const context = {
    repository: run.repository,
    sha: pullRequest.head?.sha ?? run.sha,
    fileCount: files.length,
    ...(inputs.waitForConfirmation ? { wait: { minutes: inputs.waitForConfirmation } } : {}),
  };
  const cut = listCut(pullRequest, files.length);
  if (cut) {
    const said = {
      body: notCheckedComment(cut, false, context),
      passes: false,
      outcome: 'not_checked',
      summary: `Sore Spot: nothing was checked. ${cut}`,
      worth: true,
    };
    return finish(deps, said, pullRequest.number);
  }
  const requests = checkRequests({
    repository: knownRepository(deps),
    pullRequest,
    change: changeOf(files),
    workItemKey: inputs.keys[0],
    byAgent: await byAgent(deps, run.repository, pullRequest),
  });
  // One request after another: a large pull request is a few, never a burst.
  const askBridge = async () => {
    /** @type {CheckReply[]} */
    const replies = [];
    for (const request of requests) {
      try {
        replies.push(await deps.bridge(request));
      } catch (error) {
        // A batch out of reach never passes a change an earlier batch already held.
        if (error instanceof BridgeUnreachable && replies.some((reply) => !reply.passes)) break;
        throw error;
      }
    }
    return combineCheckReplies(replies);
  };
  const first = await ask(deps, askBridge, context);
  const said = await afterWaiting(deps, pullRequest.number, {
    said: first,
    askBridge,
    context,
    requests: requests.length,
  });
  return finish(deps, said, pullRequest.number);
}
