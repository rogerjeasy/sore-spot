// @ts-check
/** Calls Sore Spot's bridge: one signed POST, with a time limit. */
import { signedHeaders } from './sign.mjs';

const TIME_LIMIT_MS = 15_000;

/** Sore Spot could not be reached, or did not accept the pairing: nothing was checked. */
export class BridgeUnreachable extends Error {}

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
  const body = JSON.stringify(request);
  /** @type {Response} */
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: signedHeaders(secret, body),
      body,
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    });
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    throw new BridgeUnreachable(`Sore Spot could not be reached (${why}).`);
  }
  const text = await response.text();
  if (response.status === 400) throw new BridgeRefused(errorOf(text) ?? 'Sore Spot refused this.');
  if (response.status === 401)
    throw new BridgeUnreachable(
      'Sore Spot did not accept the signature. Pair again in Jira, and update both secrets.',
    );
  if (!response.ok) throw new BridgeUnreachable(`Sore Spot answered ${response.status}.`);
  return /** @type {T} */ (JSON.parse(text));
}
