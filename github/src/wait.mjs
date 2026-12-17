// @ts-check
/**
 * The check's wait. When every answer is given and only a person's confirmation in Jira is
 * missing, the check can wait for it (the input wait-for-confirmation, in minutes), asking Sore
 * Spot again every 30 seconds with the same check, freshly signed, and pass by itself once a
 * person confirms. Nobody has to re-run the job.
 *
 * Gentle on Sore Spot: one check every 30 seconds (longer when a large pull request takes more
 * than one request), at most 30 minutes, so at most 60 checks a run. A check that records
 * nothing new records nothing again, so waiting adds no pressure to any sore spot.
 */
import { BridgeNotAccepted, BridgeRefused, BridgeUnreachable } from './bridge.mjs';
import { awaitingConfirmation } from './comment.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */
/** @typedef {import('./types').CheckReply} CheckReply */

/** How often Sore Spot is asked again, for each request a check takes. */
export const POLL_MS = 30_000;

/**
 * Whether to wait: the workflow asks for it, and the only thing missing is a confirmation.
 * @param {Deps} deps
 * @param {CheckReply | undefined} reply
 * @returns {reply is CheckReply}
 */
export const worthWaiting = (deps, reply) =>
  deps.inputs.waitForConfirmation > 0 &&
  Boolean(reply) &&
  !reply?.passes &&
  awaitingConfirmation(/** @type {CheckReply} */ (reply));

/** @param {number} ms */
const left = (ms) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return seconds >= 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds} s`;
};

/**
 * Asks once more. A Sore Spot that cannot be heard this time is asked again next time; one that
 * refuses, or does not accept the pairing, will not change its mind, so the wait ends.
 * @param {Deps} deps
 * @param {() => Promise<CheckReply>} ask
 * @returns {Promise<{ reply?: CheckReply; stop: boolean }>}
 */
async function askAgain(deps, ask) {
  try {
    return { reply: await ask(), stop: false };
  } catch (error) {
    const refused = error instanceof BridgeRefused || error instanceof BridgeNotAccepted;
    if (!refused && !(error instanceof BridgeUnreachable)) throw error;
    deps.log.info(
      refused
        ? `Sore Spot refused the check (${error.message}). The wait ends.`
        : 'Sore Spot could not be reached this time; it is asked again in a moment.',
    );
    return { stop: refused };
  }
}

/**
 * Waits for a person to confirm, asking every POLL_MS × requests. One plain line a time asked.
 * @param {Deps} deps
 * @param {object} wait
 * @param {CheckReply} wait.reply The reply that is waiting for a confirmation.
 * @param {() => Promise<CheckReply>} wait.ask The same check again, freshly signed.
 * @param {number} [wait.requests] How many requests one check takes.
 * @returns {Promise<{ reply: CheckReply; ranOut: boolean; stopped?: boolean }>}
 */
export async function waitForConfirmation(deps, { reply, ask, requests = 1 }) {
  const minutes = deps.inputs.waitForConfirmation;
  const every = POLL_MS * Math.max(1, requests);
  const deadline = deps.now() + minutes * 60_000;
  deps.log.info(
    `Sore Spot: waiting up to ${minutes} min for a person to confirm the answer in Jira, asking every ${every / 1000} s.`,
  );
  let latest = reply;
  while (deps.now() + every <= deadline) {
    await deps.sleep(every);
    const { reply: next, stop } = await askAgain(deps, ask);
    if (stop) return { reply: latest, ranOut: false, stopped: true };
    if (!next) continue;
    latest = next;
    if (!awaitingConfirmation(next) || next.passes) {
      deps.log.info(
        next.passes
          ? 'Sore Spot: confirmed in Jira. The check passes.'
          : "Sore Spot: the check's result changed in Jira. The wait ends.",
      );
      return { reply: next, ranOut: false };
    }
    deps.log.info(`Sore Spot: not confirmed yet; ${left(deadline - deps.now())} left.`);
  }
  deps.log.info(`Sore Spot: no person confirmed within ${minutes} min.`);
  return { reply: latest, ranOut: true };
}
