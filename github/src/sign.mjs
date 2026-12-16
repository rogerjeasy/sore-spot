// @ts-check
/**
 * The bridge's one trust rule, from the sending side: the same signature Sore Spot checks in
 * src/shared/bridge/signature.ts. An HMAC-SHA256, with the pairing secret, of the timestamp,
 * a dot, and the exact body sent. A test holds the two together.
 */
import { createHmac } from 'node:crypto';

/**
 * @param {string} secret
 * @param {string} timestamp
 * @param {string} body
 */
export const signBody = (secret, timestamp, body) =>
  createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');

/**
 * The pairing a bridge address names, as "?pairing=<id>": a repository paired on its own. The
 * address of the site-wide secret, paired before scopes existed, names none.
 * @param {string} url
 * @returns {string | undefined}
 */
export function pairingIdInUrl(url) {
  try {
    const id = new URL(url).searchParams.get('pairing') ?? '';
    return /^[0-9a-f]{16}$/.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The headers that go with a body, signed now, naming the pairing whose secret signed it.
 * @param {string} secret
 * @param {string} body
 * @param {number} [now]
 * @param {string} [pairingId]
 * @returns {Record<string, string>}
 */
export function signedHeaders(secret, body, now = Date.now(), pairingId) {
  const timestamp = String(now);
  return {
    'Content-Type': 'application/json',
    'x-sore-spot-timestamp': timestamp,
    'x-sore-spot-signature': signBody(secret, timestamp, body),
    ...(pairingId ? { 'x-sore-spot-pairing': pairingId } : {}),
  };
}
