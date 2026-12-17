// @ts-check
/** Calls Sore Spot's bridge: one signed POST, with a time limit. */
import { pairingIdInUrl, signedHeaders } from './sign.mjs';

const TIME_LIMIT_MS = 15_000;

/**
 * Sore Spot could not be reached, or did not accept the pairing: nothing was checked. The
 * message is fixed words, safe for a pull request; `detail` is for the job log only, and never
 * holds the bridge's address, which is a secret.
 */
export class BridgeUnreachable extends Error {
  /**
   * @param {string} message
   * @param {string} [detail]
   */
  constructor(message, detail) {
    super(message);
    this.detail = detail;
  }
}

/** Sore Spot answered, and did not accept the pairing: trying again cannot help. */
export class BridgeNotAccepted extends BridgeUnreachable {}

/** The words shown when the bridge did not answer at all. */
export const NOT_REACHED = 'Sore Spot could not be reached.';

/**
 * Why a call failed, without the address: an error name and a system code, such as
 * "TypeError (ECONNREFUSED)" or "TimeoutError". Never the error's message, which may hold it.
 * @param {unknown} error
 */
export function failureKind(error) {
  if (!(error instanceof Error)) return 'unknown error';
  const cause = /** @type {{ cause?: { code?: unknown } }} */ (error).cause;
  const code =
    typeof cause?.code === 'string' && /^[A-Z_]{2,40}$/.test(cause.code) ? cause.code : '';
  const name = /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : 'Error';
  return code ? `${name} (${code})` : name;
}

/** Sore Spot read the request and refused it, in plain words. */
export class BridgeRefused extends Error {}

/** @param {string} text */
const errorOf = (text) => {
  try {
    return /** @type {{ error?: string }} */ (JSON.parse(text)).error;
  } catch {
    return undefined;
  }
};

/**
 * @template T
 * @param {object} call
 * @param {string} call.url
 * @param {string} call.secret
 * @param {object} call.request
 * @param {typeof fetch} [call.fetchImpl]
 * @returns {Promise<T>}
 */
export async function callBridge({ url, secret, request, fetchImpl = fetch }) {
  // Says which code host speaks: a repository's own pairing speaks for GitHub only.
  const body = JSON.stringify({ ...request, host: 'github' });
  /** @type {Response} */
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: signedHeaders(secret, body, Date.now(), pairingIdInUrl(url)),
      body,
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
  } catch (error) {
    throw new BridgeUnreachable(NOT_REACHED, failureKind(error));
  }
  const text = await response.text();
  if (response.status === 400) throw new BridgeRefused(errorOf(text) ?? 'Sore Spot refused this.');
  if (response.status === 401)
    throw new BridgeNotAccepted(
      'Sore Spot did not accept the signature. Pair again in Jira (Settings, Pair a code host), and update both secrets.',
    );
  if (!response.ok) throw new BridgeUnreachable(`Sore Spot answered ${response.status}.`);
  try {
    return /** @type {T} */ (JSON.parse(text));
  } catch {
    throw new BridgeUnreachable('Sore Spot answered with something that is not JSON.');
  }
}
