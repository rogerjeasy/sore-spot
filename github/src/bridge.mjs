// @ts-check
/** Calls Sore Spot's bridge: one signed POST, with a time limit. */
import { pairingIdInUrl, signedHeaders } from './sign.mjs';

const TIME_LIMIT_MS = 15_000;

/**
 * No check came back, for a reason outside the request: nothing was checked. Thrown as it is,
 * no connection to Sore Spot could be made at all (an unknown host, a refused connection, an
 * unreachable host or network, a connect timeout): the only failure `fail-open` passes outright.
 * The message is fixed words, safe for a pull request; `detail` is for the job log only, and
 * never holds the bridge's address, which is a secret.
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

/**
 * Sore Spot was reached, or may have been, and gave no check: a 5xx, no reply in time, or a
 * connection that dropped after it was made. A very large change could cause that on purpose,
 * so the check pings Sore Spot before `fail-open` may pass it (check.mjs).
 */
export class BridgeSlow extends BridgeUnreachable {}

/** The words shown when the bridge did not answer at all. */
export const NOT_REACHED = 'Sore Spot could not be reached.';

/** The words shown when a check failed but a ping was answered: Sore Spot is up. */
export const UP_BUT_NOT_CHECKED = 'Sore Spot is up but could not check this change.';

/** Failures before any byte reached Sore Spot. */
const BEFORE_CONNECTING =
  /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|UND_ERR_CONNECT_TIMEOUT)$/;

/**
 * Whether a failed fetch failed before connecting. undici's "fetch failed" is judged by the
 * error it wraps; anything not known to be before connecting (a timeout, a reset) may have
 * reached Sore Spot.
 * @param {unknown} error
 */
function beforeConnecting(error) {
  if (!(error instanceof Error)) return false;
  const cause = /** @type {{ cause?: { code?: unknown; name?: unknown } }} */ (error).cause;
  const code = typeof cause?.code === 'string' ? cause.code : '';
  return BEFORE_CONNECTING.test(code) || cause?.name === 'ConnectTimeoutError';
}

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

/**
 * Sore Spot answered, and gave no check: a 4xx, or a reply that cannot be read. It always fails
 * a check, `fail-open` or not.
 */
export class BridgeRefused extends Error {}

/** Sore Spot answered, and did not accept the pairing: trying again cannot help. */
export class BridgeNotAccepted extends BridgeRefused {}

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
    if (beforeConnecting(error)) throw new BridgeUnreachable(NOT_REACHED, failureKind(error));
    throw new BridgeSlow('Sore Spot did not answer in time.', failureKind(error));
  }
  /** @type {string} */
  let text;
  try {
    text = await response.text();
  } catch (error) {
    throw new BridgeSlow('Sore Spot did not answer in time.', failureKind(error));
  }
  const status = response.status;
  if (status === 400) throw new BridgeRefused(errorOf(text) ?? 'Sore Spot refused this.');
  if (status === 401)
    throw new BridgeNotAccepted(
      'Sore Spot did not accept the signature. Pair again in Jira (Settings, Pair a code host), and update both secrets.',
    );
  if (status >= 400 && status < 500) throw new BridgeRefused(`Sore Spot refused this (${status}).`);
  if (!response.ok) throw new BridgeSlow(`Sore Spot answered ${status}.`);
  try {
    return /** @type {T} */ (JSON.parse(text));
  } catch {
    throw new BridgeRefused('Sore Spot answered with something that is not JSON.');
  }
}
