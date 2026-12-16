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
 * The headers that go with a body, signed now.
 * @param {string} secret
 * @param {string} body
 * @param {number} [now]
 * @returns {Record<string, string>}
 */
export function signedHeaders(secret, body, now = Date.now()) {
  const timestamp = String(now);
  return {
    'Content-Type': 'application/json',
    'x-sore-spot-timestamp': timestamp,
    'x-sore-spot-signature': signBody(secret, timestamp, body),
  };
}
