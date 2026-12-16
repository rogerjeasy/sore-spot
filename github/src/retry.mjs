// @ts-check
/** One request to Sore Spot, tried again while Sore Spot cannot be reached. */
import { BridgeNotAccepted, BridgeUnreachable } from './bridge.mjs';

/** @typedef {import('./modes.mjs').Deps} Deps */

/** How often a request is tried when Sore Spot cannot be reached, and how long it waits. */
export const ATTEMPTS = 3;
const WAIT_MS = 2000;

/**
 * Sends one request, and again, waiting longer each time, while Sore Spot cannot be reached.
 * A refusal, or a pairing Sore Spot does not accept, is not tried again.
 * @param {Deps} deps
 * @param {object} request
 * @returns {Promise<any>}
 */
export async function sendWithRetry(deps, request) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await deps.bridge(request);
    } catch (error) {
      const again =
        error instanceof BridgeUnreachable &&
        !(error instanceof BridgeNotAccepted) &&
        attempt < ATTEMPTS;
      if (!again) throw error;
      deps.log.info(
        `Sore Spot could not be reached; trying again (${attempt + 1} of ${ATTEMPTS}).`,
      );
      await deps.sleep(WAIT_MS * 2 ** (attempt - 1));
    }
  }
}
